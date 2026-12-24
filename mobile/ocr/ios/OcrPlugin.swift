import Capacitor
import Foundation
import UIKit
import Vision

@objc(OcrPlugin)
public class OcrPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "OcrPlugin"
    public let jsName = "Ocr"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)]

    @objc func read(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"), let data = Data(base64Encoded: base64), let image = UIImage(data: data)?.cgImage else {
            call.reject("Image illisible")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.recognitionLanguages = ["fr-FR", "en-US"]
            do {
                try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
                let lines: [[String: Any]] = (request.results ?? []).compactMap { item in
                    guard let text = item.topCandidates(1).first?.string else { return nil }
                    let box = item.boundingBox
                    return ["text": text, "x": Double(box.minX), "y": Double(1 - box.maxY), "w": Double(box.width), "h": Double(box.height)]
                }
                call.resolve(["lines": lines])
            } catch {
                call.reject("Lecture impossible")
            }
        }
    }
}
