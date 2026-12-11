import Foundation
import UIKit
import AVFoundation
import Vision
import Photos
import CoreMotion
import CoreImage
import ImageIO
import Capacitor

/// Full-screen camera preview that sits *behind* the transparent web view.
final class LivePreviewView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
}

/// OpticSense Live Shoot.
/// Streams the iPhone's real auto-exposure metering (ISO, shutter, aperture, exposure offset,
/// white-balance Kelvin), luminance statistics, motion, and on-device Vision subject detection
/// to the web layer, and captures photos / records video straight into the Photos library.
@objc(LiveShootPlugin)
public class LiveShootPlugin: CAPPlugin, CAPBridgedPlugin,
    AVCaptureVideoDataOutputSampleBufferDelegate,
    AVCaptureAudioDataOutputSampleBufferDelegate,
    AVCapturePhotoCaptureDelegate {

    public let identifier = "LiveShootPlugin"
    public let jsName = "LiveShoot"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setMode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setZoom", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "focusAt", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "capturePhoto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureProbe", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRecording", returnType: CAPPluginReturnPromise),
    ]

    // MARK: - Capture graph

    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "opticsense.live.session")
    private let dataQueue = DispatchQueue(label: "opticsense.live.data", qos: .userInitiated)
    private let visionQueue = DispatchQueue(label: "opticsense.live.vision", qos: .userInitiated)

    private var device: AVCaptureDevice?
    private var videoInput: AVCaptureDeviceInput?
    private var audioInput: AVCaptureDeviceInput?
    private let videoOutput = AVCaptureVideoDataOutput()
    private let audioOutput = AVCaptureAudioDataOutput()
    private let photoOutput = AVCapturePhotoOutput()
    private var currentMode = "photo"

    private var previewView: LivePreviewView?
    private var savedWebViewOpaque = true
    private var savedWebViewBackground: UIColor?
    private var savedScrollBackground: UIColor?

    private let motionManager = CMMotionManager()
    private let ciContext = CIContext(options: nil)

    // MARK: - Analysis state (dataQueue)

    private var frameCounter = 0
    private var previousGrid: [Float] = []
    private var lastVisionTime: CFTimeInterval = 0
    private var visionBusy = false
    private var visionCycle = 0
    private var lastLabels: [[String: Any]] = []

    // MARK: - Recording state (dataQueue)

    private enum RecordState { case idle, armed, recording, finishing }
    private var recordState: RecordState = .idle
    private var writer: AVAssetWriter?
    private var writerVideoInput: AVAssetWriterInput?
    private var writerAudioInput: AVAssetWriterInput?
    private var recordStart: CMTime = .invalid
    private var lastVideoTime: CMTime = .invalid
    private var recordURL: URL?
    private var recordThumbnail: String?

    private var pendingPhotoCall: CAPPluginCall?
    private var pendingProbeCall: CAPPluginCall?
    private var wideZoomBase: CGFloat = 1.0

    // MARK: - Plugin methods

    @objc func start(_ call: CAPPluginCall) {
        let mode = call.getString("mode") ?? "photo"
        AVCaptureDevice.requestAccess(for: .video) { granted in
            guard granted else {
                call.reject("Camera access was denied. Enable it in Settings › OpticSense.", "DENIED")
                return
            }
            self.requestAudioIfNeeded(mode: mode) { audioAllowed in
                self.sessionQueue.async {
                    do {
                        try self.configureSession(mode: mode, includeAudio: audioAllowed)
                    } catch {
                        call.reject("Could not start the camera: \(error.localizedDescription)", "CONFIG")
                        return
                    }
                    if !self.session.isRunning {
                        self.session.startRunning()
                    }
                    self.startMotion()
                    let info = self.deviceInfo()
                    DispatchQueue.main.async {
                        self.attachPreview()
                        call.resolve(info)
                    }
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        dataQueue.async {
            if self.recordState == .armed || self.recordState == .recording {
                self.writer?.cancelWriting()
                self.cleanupRecordFile()
                self.resetRecordingState()
            }
        }
        sessionQueue.async {
            if self.session.isRunning {
                self.session.stopRunning()
            }
            self.stopMotion()
            DispatchQueue.main.async {
                self.detachPreview()
                call.resolve()
            }
        }
    }

    @objc func setMode(_ call: CAPPluginCall) {
        let mode = call.getString("mode") ?? "photo"
        requestAudioIfNeeded(mode: mode) { audioAllowed in
            self.sessionQueue.async {
                self.session.beginConfiguration()
                self.applyMode(mode, includeAudio: audioAllowed)
                self.session.commitConfiguration()
                let info = self.deviceInfo()
                DispatchQueue.main.async {
                    call.resolve(info)
                }
            }
        }
    }

    @objc func setZoom(_ call: CAPPluginCall) {
        let requested = CGFloat(call.getDouble("factor") ?? 1.0)
        sessionQueue.async {
            guard let d = self.device else {
                call.reject("Camera not running", "NOT_RUNNING")
                return
            }
            do {
                try d.lockForConfiguration()
                let maxZoom = min(d.maxAvailableVideoZoomFactor, 10.0)
                let scaled = requested * self.wideZoomBase
                let factor = max(d.minAvailableVideoZoomFactor, min(scaled, maxZoom))
                d.ramp(toVideoZoomFactor: factor, withRate: 8.0)
                d.unlockForConfiguration()
                call.resolve(["zoom": Double(factor / max(self.wideZoomBase, 0.5))])
            } catch {
                call.reject("Zoom failed: \(error.localizedDescription)", "ZOOM")
            }
        }
    }

    @objc func focusAt(_ call: CAPPluginCall) {
        let nx = CGFloat(call.getDouble("x") ?? 0.5)
        let ny = CGFloat(call.getDouble("y") ?? 0.5)
        DispatchQueue.main.async {
            guard let pv = self.previewView else {
                call.reject("Camera not running", "NOT_RUNNING")
                return
            }
            let layerPoint = CGPoint(x: nx * pv.bounds.width, y: ny * pv.bounds.height)
            let devicePoint = pv.previewLayer.captureDevicePointConverted(fromLayerPoint: layerPoint)
            self.sessionQueue.async {
                guard let d = self.device else {
                    call.reject("Camera not running", "NOT_RUNNING")
                    return
                }
                do {
                    try d.lockForConfiguration()
                    if d.isFocusPointOfInterestSupported {
                        d.focusPointOfInterest = devicePoint
                        if d.isFocusModeSupported(.continuousAutoFocus) {
                            d.focusMode = .continuousAutoFocus
                        } else if d.isFocusModeSupported(.autoFocus) {
                            d.focusMode = .autoFocus
                        }
                    }
                    if d.isExposurePointOfInterestSupported {
                        d.exposurePointOfInterest = devicePoint
                        if d.isExposureModeSupported(.continuousAutoExposure) {
                            d.exposureMode = .continuousAutoExposure
                        }
                    }
                    d.unlockForConfiguration()
                    call.resolve()
                } catch {
                    call.reject("Focus failed: \(error.localizedDescription)", "FOCUS")
                }
            }
        }
    }

    /// Captures a single multi-zoom optical probe frame (hardware zoom ramp -> settle -> spectral + EXIF + Vision analysis + thumbnail)
    @objc func captureProbe(_ call: CAPPluginCall) {
        let requestedLogicalZoom = CGFloat(call.getDouble("zoom") ?? 1.0)
        sessionQueue.async {
            guard self.session.isRunning, let d = self.device else {
                call.reject("Camera not running", "NOT_RUNNING")
                return
            }
            do {
                try d.lockForConfiguration()
                let maxZoom = min(d.maxAvailableVideoZoomFactor, 8.0)
                let hwZoom = max(d.minAvailableVideoZoomFactor, min(requestedLogicalZoom * self.wideZoomBase, maxZoom))
                d.videoZoomFactor = hwZoom
                d.unlockForConfiguration()
            } catch {
                // Proceed even if zoom clamp fails
            }

            // Allow hardware AE/AF & lens switchover to settle cleanly (~260ms)
            self.dataQueue.asyncAfter(deadline: .now() + 0.26) {
                self.pendingProbeCall = call
            }
        }
    }

    @objc func capturePhoto(_ call: CAPPluginCall) {
        sessionQueue.async {
            guard self.session.isRunning, self.session.outputs.contains(self.photoOutput) else {
                call.reject("Camera not running", "NOT_RUNNING")
                return
            }
            if self.pendingPhotoCall != nil {
                call.reject("A photo is already being captured", "BUSY")
                return
            }
            let settings: AVCapturePhotoSettings
            if self.photoOutput.availablePhotoCodecTypes.contains(.hevc) {
                settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.hevc])
            } else {
                settings = AVCapturePhotoSettings()
            }
            self.applyPortrait(self.photoOutput.connection(with: .video))
            self.pendingPhotoCall = call
            self.photoOutput.capturePhoto(with: settings, delegate: self)
        }
    }

    @objc func startRecording(_ call: CAPPluginCall) {
        dataQueue.async {
            guard self.recordState == .idle else {
                call.reject("Already recording", "BUSY")
                return
            }
            guard let videoSettings = self.videoOutput.recommendedVideoSettingsForAssetWriter(writingTo: .mov) else {
                call.reject("Video recording is not available", "UNAVAILABLE")
                return
            }
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("OpticSense-\(UUID().uuidString).mov")
            do {
                let w = try AVAssetWriter(outputURL: url, fileType: .mov)
                let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
                vIn.expectsMediaDataInRealTime = true
                guard w.canAdd(vIn) else {
                    call.reject("Cannot record video", "WRITER")
                    return
                }
                w.add(vIn)
                var aIn: AVAssetWriterInput?
                if self.audioInput != nil,
                   let raw = self.audioOutput.recommendedAudioSettingsForAssetWriter(writingTo: .mov) as? [String: Any] {
                    let input = AVAssetWriterInput(mediaType: .audio, outputSettings: raw)
                    input.expectsMediaDataInRealTime = true
                    if w.canAdd(input) {
                        w.add(input)
                        aIn = input
                    }
                }
                self.writer = w
                self.writerVideoInput = vIn
                self.writerAudioInput = aIn
                self.recordURL = url
                self.recordStart = .invalid
                self.lastVideoTime = .invalid
                self.recordThumbnail = nil
                self.recordState = .armed
                call.resolve(["audio": aIn != nil])
            } catch {
                call.reject("Cannot record video: \(error.localizedDescription)", "WRITER")
            }
        }
    }

    @objc func stopRecording(_ call: CAPPluginCall) {
        dataQueue.async {
            switch self.recordState {
            case .idle, .finishing:
                call.reject("Not recording", "NOT_RECORDING")
            case .armed:
                self.writer?.cancelWriting()
                self.cleanupRecordFile()
                self.resetRecordingState()
                call.resolve(["saved": false, "duration": 0])
            case .recording:
                guard let w = self.writer else {
                    self.resetRecordingState()
                    call.reject("Recorder unavailable", "WRITER")
                    return
                }
                self.recordState = .finishing
                self.writerVideoInput?.markAsFinished()
                self.writerAudioInput?.markAsFinished()
                var duration = 0.0
                if self.recordStart.isValid && self.lastVideoTime.isValid {
                    duration = max(0, CMTimeGetSeconds(CMTimeSubtract(self.lastVideoTime, self.recordStart)))
                }
                let url = self.recordURL
                let thumb = self.recordThumbnail
                w.finishWriting {
                    let completed = w.status == .completed
                    let finish: (Bool) -> Void = { saved in
                        if let url = url { try? FileManager.default.removeItem(at: url) }
                        var result: [String: Any] = ["saved": saved, "duration": self.finite(duration)]
                        if let thumb = thumb { result["thumbnail"] = thumb }
                        call.resolve(result)
                    }
                    self.dataQueue.async { self.resetRecordingState() }
                    guard completed, let url = url else {
                        finish(false)
                        return
                    }
                    self.saveToPhotos(videoURL: url, completion: finish)
                }
            }
        }
    }

    // MARK: - Session configuration (sessionQueue)

    private func configureSession(mode: String, includeAudio: Bool) throws {
        session.beginConfiguration()
        defer { session.commitConfiguration() }

        if videoInput == nil {
            let preferredTypes: [AVCaptureDevice.DeviceType] = [
                .builtInTripleCamera,
                .builtInDualWideCamera,
                .builtInDualCamera,
                .builtInWideAngleCamera,
            ]
            let discovery = AVCaptureDevice.DiscoverySession(
                deviceTypes: preferredTypes,
                mediaType: .video,
                position: .back
            )
            guard let cam = discovery.devices.first ?? AVCaptureDevice.default(for: .video) else {
                throw NSError(domain: "OpticSense", code: 1, userInfo: [NSLocalizedDescriptionKey: "No camera found"])
            }
            let input = try AVCaptureDeviceInput(device: cam)
            guard session.canAddInput(input) else {
                throw NSError(domain: "OpticSense", code: 2, userInfo: [NSLocalizedDescriptionKey: "Camera input unavailable"])
            }
            session.addInput(input)
            videoInput = input
            device = cam

            // On virtual triple/dual-wide cameras, first switchover factor is 1x Wide (min is 0.5x UltraWide!)
            if cam.deviceType == .builtInTripleCamera || cam.deviceType == .builtInDualWideCamera,
               let wideFactor = cam.virtualDeviceSwitchOverVideoZoomFactors.first {
                wideZoomBase = CGFloat(truncating: wideFactor)
                try? cam.lockForConfiguration()
                cam.videoZoomFactor = wideZoomBase
                cam.unlockForConfiguration()
            } else {
                wideZoomBase = 1.0
            }
        }

        if !session.outputs.contains(videoOutput) {
            videoOutput.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
            videoOutput.alwaysDiscardsLateVideoFrames = true
            videoOutput.setSampleBufferDelegate(self, queue: dataQueue)
            if session.canAddOutput(videoOutput) {
                session.addOutput(videoOutput)
            }
        }

        if !session.outputs.contains(photoOutput), session.canAddOutput(photoOutput) {
            session.addOutput(photoOutput)
        }

        applyMode(mode, includeAudio: includeAudio)
    }

    /// Must be called between begin/commitConfiguration on sessionQueue.
    private func applyMode(_ mode: String, includeAudio: Bool) {
        let preset: AVCaptureSession.Preset = mode == "video" ? .high : .photo
        if session.canSetSessionPreset(preset) {
            session.sessionPreset = preset
        }
        if mode == "video" && includeAudio {
            if audioInput == nil, let mic = AVCaptureDevice.default(for: .audio),
               let input = try? AVCaptureDeviceInput(device: mic), session.canAddInput(input) {
                session.addInput(input)
                audioInput = input
            }
            if audioInput != nil, !session.outputs.contains(audioOutput), session.canAddOutput(audioOutput) {
                audioOutput.setSampleBufferDelegate(self, queue: dataQueue)
                session.addOutput(audioOutput)
            }
        } else {
            if let input = audioInput {
                session.removeInput(input)
                audioInput = nil
            }
            if session.outputs.contains(audioOutput) {
                session.removeOutput(audioOutput)
            }
        }
        currentMode = mode
        applyPortrait(videoOutput.connection(with: .video))
        applyPortrait(photoOutput.connection(with: .video))
    }

    private func applyPortrait(_ connection: AVCaptureConnection?) {
        guard let c = connection else { return }
        if #available(iOS 17.0, *) {
            if c.isVideoRotationAngleSupported(90) {
                c.videoRotationAngle = 90
            }
        } else {
            if c.isVideoOrientationSupported {
                c.videoOrientation = .portrait
            }
        }
    }

    private func requestAudioIfNeeded(mode: String, completion: @escaping (Bool) -> Void) {
        guard mode == "video" else {
            completion(false)
            return
        }
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized:
            completion(true)
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .audio) { completion($0) }
        default:
            completion(false)
        }
    }

    private func deviceInfo() -> [String: Any] {
        guard let d = device else { return [:] }
        let base = max(Double(wideZoomBase), 1.0)
        return [
            "aperture": finite(Double(d.lensAperture)),
            "fovDeg": finite(Double(d.activeFormat.videoFieldOfView)),
            "minZoom": finite(Double(d.minAvailableVideoZoomFactor) / base),
            "maxZoom": finite(Double(min(d.maxAvailableVideoZoomFactor, 10.0)) / base),
            "mode": currentMode,
            "audio": audioInput != nil,
        ]
    }

    // MARK: - Preview attachment (main thread)

    private func attachPreview() {
        guard previewView == nil, let webView = bridge?.webView else { return }
        let pv = LivePreviewView(frame: webView.bounds)
        pv.previewLayer.session = session
        pv.previewLayer.videoGravity = .resizeAspectFill
        pv.backgroundColor = .black
        pv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        applyPortrait(pv.previewLayer.connection)

        if let host = webView.superview {
            pv.frame = webView.frame
            host.insertSubview(pv, belowSubview: webView)
        } else {
            webView.insertSubview(pv, at: 0)
        }
        previewView = pv

        savedWebViewOpaque = webView.isOpaque
        savedWebViewBackground = webView.backgroundColor
        savedScrollBackground = webView.scrollView.backgroundColor
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
    }

    private func detachPreview() {
        previewView?.previewLayer.session = nil
        previewView?.removeFromSuperview()
        previewView = nil
        if let webView = bridge?.webView {
            webView.isOpaque = savedWebViewOpaque
            webView.backgroundColor = savedWebViewBackground
            webView.scrollView.backgroundColor = savedScrollBackground
        }
    }

    // MARK: - Motion

    private func startMotion() {
        if motionManager.isGyroAvailable && !motionManager.isGyroActive {
            motionManager.gyroUpdateInterval = 1.0 / 20.0
            motionManager.startGyroUpdates()
        }
    }

    private func stopMotion() {
        if motionManager.isGyroActive {
            motionManager.stopGyroUpdates()
        }
    }

    // MARK: - Sample buffers (dataQueue)

    public func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        if output === audioOutput {
            appendAudio(sampleBuffer)
            return
        }
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)

        handleRecording(sampleBuffer, pixelBuffer: pixelBuffer, pts: pts)

        // Fulfill any pending multi-shot optical probe request strictly in RAM (zero photos saved or returned!)
        if let probeCall = pendingProbeCall {
            pendingProbeCall = nil
            let stats = computeFrameStatsDict(pixelBuffer)
            visionQueue.async { [weak self] in
                guard let self = self else { return }
                let visionDict = self.performVisionSync(pixelBuffer, classify: true)
                let payload: [String: Any] = [
                    "frame": stats,
                    "vision": visionDict,
                ]
                probeCall.resolve(payload)
            }
        }

        frameCounter += 1
        if frameCounter % 3 == 0 {
            let stats = computeFrameStatsDict(pixelBuffer)
            notifyListeners("frame", data: stats)
        }

        let now = CACurrentMediaTime()
        if !visionBusy && now - lastVisionTime > 0.4 {
            lastVisionTime = now
            visionBusy = true
            visionCycle += 1
            let classify = visionCycle % 2 == 1
            visionQueue.async { [weak self] in
                self?.runVision(pixelBuffer, classify: classify)
            }
        }
    }

    private func handleRecording(_ sampleBuffer: CMSampleBuffer, pixelBuffer: CVPixelBuffer, pts: CMTime) {
        if recordState == .armed, let w = writer {
            if w.startWriting() {
                w.startSession(atSourceTime: pts)
                recordStart = pts
                recordState = .recording
                recordThumbnail = thumbnail(from: pixelBuffer)
            } else {
                w.cancelWriting()
                cleanupRecordFile()
                resetRecordingState()
                notifyListeners("recordingError", data: ["message": w.error?.localizedDescription ?? "Recorder failed to start"])
                return
            }
        }
        if recordState == .recording, let vIn = writerVideoInput, vIn.isReadyForMoreMediaData {
            if vIn.append(sampleBuffer) {
                lastVideoTime = pts
            }
        }
    }

    private func appendAudio(_ sampleBuffer: CMSampleBuffer) {
        guard recordState == .recording, recordStart.isValid,
              let aIn = writerAudioInput, aIn.isReadyForMoreMediaData else { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        if CMTimeCompare(pts, recordStart) >= 0 {
            aIn.append(sampleBuffer)
        }
    }

    private func resetRecordingState() {
        writer = nil
        writerVideoInput = nil
        writerAudioInput = nil
        recordURL = nil
        recordStart = .invalid
        lastVideoTime = .invalid
        recordThumbnail = nil
        recordState = .idle
    }

    private func cleanupRecordFile() {
        if let url = recordURL {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private func computeFrameStatsDict(_ pixelBuffer: CVPixelBuffer) -> [String: Any] {
        CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(pixelBuffer) else { return [:] }

        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
        let ptr = base.assumingMemoryBound(to: UInt8.self)

        let gx = 36
        let gy = 48
        var grid = [Float](repeating: 0, count: gx * gy)
        var hist = [Int](repeating: 0, count: 16)
        var sum: Float = 0
        var clipHigh = 0
        var clipLow = 0
        var greenDom = 0
        var blueCyanDom = 0
        var warmDom = 0
        var topSum: Float = 0
        var topCount: Float = 0
        var botSum: Float = 0
        var botCount: Float = 0
        var edgeSum: Float = 0

        for j in 0..<gy {
            let y = min(height - 1, (j * height + height / 2) / gy)
            for i in 0..<gx {
                let x = min(width - 1, (i * width + width / 2) / gx)
                let o = y * bytesPerRow + x * 4
                let b = Float(ptr[o])
                let g = Float(ptr[o + 1])
                let r = Float(ptr[o + 2])
                let l = 0.2126 * r + 0.7152 * g + 0.0722 * b
                grid[j * gx + i] = l
                sum += l
                hist[min(15, Int(l / 16))] += 1
                if max(r, max(g, b)) >= 250 { clipHigh += 1 }
                if l <= 6 { clipLow += 1 }
                if g > r * 1.08 && g > b * 1.05 && l > 24 { greenDom += 1 }
                if b > r * 1.1 && l > 30 { blueCyanDom += 1 }
                if r > b * 1.22 && l > 28 { warmDom += 1 }
                if j < gy / 3 { topSum += l; topCount += 1 }
                if j >= (gy * 2) / 3 { botSum += l; botCount += 1 }
                if i > 0 { edgeSum += abs(l - grid[j * gx + (i - 1)]) }
            }
        }

        let count = Float(gx * gy)
        var motion: Float = 0
        if previousGrid.count == grid.count {
            var diff: Float = 0
            for k in 0..<grid.count {
                diff += abs(grid[k] - previousGrid[k])
            }
            motion = diff / count / 255.0
        }
        previousGrid = grid

        var cumulative = 0
        var p02 = 0
        var p98 = 15
        var foundLow = false
        for (idx, v) in hist.enumerated() {
            cumulative += v
            if !foundLow && Float(cumulative) >= count * 0.02 {
                p02 = idx
                foundLow = true
            }
            if Float(cumulative) >= count * 0.98 {
                p98 = idx
                break
            }
        }

        var data: [String: Any] = [
            "t": finite(CACurrentMediaTime()),
            "mean": finite(Double(sum / count / 255.0)),
            "p02": Double(p02) / 15.0,
            "p98": Double(p98) / 15.0,
            "clipHigh": finite(Double(Float(clipHigh) / count)),
            "clipLow": finite(Double(Float(clipLow) / count)),
            "greenRatio": finite(Double(Float(greenDom) / count)),
            "blueCyanRatio": finite(Double(Float(blueCyanDom) / count)),
            "warmRatio": finite(Double(Float(warmDom) / count)),
            "topSkyLuma": finite(Double((topSum / max(1, topCount)) / 255.0)),
            "bottomLuma": finite(Double((botSum / max(1, botCount)) / 255.0)),
            "edgeEnergy": finite(Double((edgeSum / count) / 255.0)),
            "hist": hist.map { Double($0) / Double(count) },
            "motion": finite(Double(motion)),
            "width": width,
            "height": height,
            "recording": recordState == .recording,
            "recordSeconds": (recordState == .recording && recordStart.isValid && lastVideoTime.isValid)
                ? finite(CMTimeGetSeconds(CMTimeSubtract(lastVideoTime, recordStart))) : 0.0,
        ]

        if let rate = motionManager.gyroData?.rotationRate {
            data["gyro"] = finite(sqrt(rate.x * rate.x + rate.y * rate.y + rate.z * rate.z))
        } else {
            data["gyro"] = 0.0
        }

        if let d = device {
            let seconds = CMTimeGetSeconds(d.exposureDuration)
            let iso = Double(d.iso)
            let aperture = Double(d.lensAperture)
            let offset = Double(d.exposureTargetOffset)
            if seconds > 0 && iso > 0 && aperture > 0 {
                let ev100 = log2(aperture * aperture / seconds) - log2(iso / 100.0) + offset
                data["ev100"] = finite(ev100)
            }
            data["iso"] = finite(iso)
            data["exposureSeconds"] = finite(seconds)
            data["aperture"] = finite(aperture)
            data["targetOffset"] = finite(offset)
            data["lensPosition"] = finite(Double(d.lensPosition))
            let hwZoom = Double(d.videoZoomFactor)
            let logicalZoom = hwZoom / max(Double(wideZoomBase), 1.0)
            data["zoom"] = finite(logicalZoom)
            let baseFov = Double(d.activeFormat.videoFieldOfView) * Double.pi / 180.0
            let effective = 2.0 * atan(tan(baseFov / 2.0) / max(0.5, hwZoom))
            let fovDeg = effective * 180.0 / Double.pi
            data["fovDeg"] = finite(fovDeg)
            // Compute exact 35mm equivalent focal length from real camera optical FOV
            let eqFocal = 36.0 / max(0.1, 2.0 * tan(effective / 2.0))
            data["eqFocalMm"] = finite(eqFocal)

            var gains = d.deviceWhiteBalanceGains
            let maxGain = d.maxWhiteBalanceGain
            gains.redGain = min(max(1.0, gains.redGain), maxGain)
            gains.greenGain = min(max(1.0, gains.greenGain), maxGain)
            gains.blueGain = min(max(1.0, gains.blueGain), maxGain)
            let tt = d.temperatureAndTintValues(for: gains)
            data["kelvin"] = finite(Double(tt.temperature))
            data["tint"] = finite(Double(tt.tint))
        }

        return data
    }

    // MARK: - Vision (visionQueue)

    private func performVisionSync(_ pixelBuffer: CVPixelBuffer, classify: Bool) -> [String: Any] {
        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .up, options: [:])
        let faces = VNDetectFaceRectanglesRequest()
        let humans = VNDetectHumanRectanglesRequest()
        humans.upperBodyOnly = false
        let animals = VNRecognizeAnimalsRequest()
        var requests: [VNRequest] = [faces, humans, animals]
        let classifier = VNClassifyImageRequest()
        if classify {
            requests.append(classifier)
        }

        do {
            try handler.perform(requests)
        } catch {
            return ["faces": [], "humans": [], "animals": [], "labels": lastLabels]
        }

        func box(_ r: CGRect) -> [String: Any] {
            return [
                "x": finite(Double(r.minX)),
                "y": finite(Double(1.0 - r.maxY)),
                "w": finite(Double(r.width)),
                "h": finite(Double(r.height)),
            ]
        }

        let faceBoxes: [[String: Any]] = (faces.results ?? []).prefix(12).map { box($0.boundingBox) }
        let humanBoxes: [[String: Any]] = (humans.results ?? []).prefix(12).map { box($0.boundingBox) }
        let animalBoxes: [[String: Any]] = (animals.results ?? []).prefix(8).map { obs in
            var b = box(obs.boundingBox)
            b["label"] = obs.labels.first?.identifier ?? "Animal"
            b["confidence"] = finite(Double(obs.labels.first?.confidence ?? obs.confidence))
            return b
        }

        if classify {
            let top = (classifier.results ?? [])
                .filter { $0.confidence > 0.12 }
                .sorted { $0.confidence > $1.confidence }
                .prefix(10)
            lastLabels = top.map { ["id": $0.identifier, "confidence": finite(Double($0.confidence))] }
        }

        return [
            "faces": faceBoxes,
            "humans": humanBoxes,
            "animals": animalBoxes,
            "labels": lastLabels,
        ]
    }

    private func runVision(_ pixelBuffer: CVPixelBuffer, classify: Bool) {
        defer { dataQueue.async { self.visionBusy = false } }
        let out = performVisionSync(pixelBuffer, classify: classify)
        notifyListeners("vision", data: out)
    }

    // MARK: - Photo capture delegate

    public func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard let call = pendingPhotoCall else { return }
        pendingPhotoCall = nil

        if let error = error {
            call.reject("Capture failed: \(error.localizedDescription)", "CAPTURE")
            return
        }
        guard let data = photo.fileDataRepresentation() else {
            call.reject("Capture produced no image data", "CAPTURE")
            return
        }

        var exifOut: [String: Any] = [:]
        if let exif = photo.metadata[kCGImagePropertyExifDictionary as String] as? [String: Any] {
            if let isos = exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber], let first = isos.first {
                exifOut["iso"] = finite(first.doubleValue)
            }
            if let t = exif[kCGImagePropertyExifExposureTime as String] as? NSNumber {
                exifOut["exposureSeconds"] = finite(t.doubleValue)
            }
            if let f = exif[kCGImagePropertyExifFNumber as String] as? NSNumber {
                exifOut["fNumber"] = finite(f.doubleValue)
            }
            if let bv = exif[kCGImagePropertyExifBrightnessValue as String] as? NSNumber {
                exifOut["brightness"] = finite(bv.doubleValue)
            }
        }

        let thumb = thumbnail(fromImageData: data)
        saveToPhotos(imageData: data) { saved in
            var result: [String: Any] = ["saved": saved, "exif": exifOut]
            if let thumb = thumb { result["thumbnail"] = thumb }
            call.resolve(result)
        }
    }

    // MARK: - Photos library

    private func withPhotoAccess(_ completion: @escaping (Bool) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            completion(status == .authorized || status == .limited)
        }
    }

    private func saveToPhotos(imageData: Data, completion: @escaping (Bool) -> Void) {
        withPhotoAccess { allowed in
            guard allowed else {
                completion(false)
                return
            }
            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .photo, data: imageData, options: nil)
            }, completionHandler: { ok, _ in
                completion(ok)
            })
        }
    }

    private func saveToPhotos(videoURL: URL, completion: @escaping (Bool) -> Void) {
        withPhotoAccess { allowed in
            guard allowed else {
                completion(false)
                return
            }
            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .video, fileURL: videoURL, options: nil)
            }, completionHandler: { ok, _ in
                completion(ok)
            })
        }
    }

    // MARK: - Thumbnails

    private func thumbnail(from pixelBuffer: CVPixelBuffer) -> String? {
        let image = CIImage(cvPixelBuffer: pixelBuffer)
        let longest = max(image.extent.width, image.extent.height)
        guard longest > 0 else { return nil }
        let scale = 360.0 / longest
        let scaled = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        guard let cg = ciContext.createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cg).jpegData(compressionQuality: 0.72)?.base64EncodedString()
    }

    private func thumbnail(fromImageData data: Data) -> String? {
        guard let image = UIImage(data: data) else { return nil }
        let longest = max(image.size.width, image.size.height)
        guard longest > 0 else { return nil }
        let scale = 360.0 / longest
        let size = CGSize(width: floor(image.size.width * scale), height: floor(image.size.height * scale))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let rendered = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        return rendered.jpegData(compressionQuality: 0.72)?.base64EncodedString()
    }

    // MARK: - Helpers

    private func finite(_ value: Double) -> Double {
        return value.isFinite ? value : 0
    }
}
