// Reconocimiento de texto con Vision (macOS). Uso: matiz-ocr <imagen>…
// Una línea JSON por imagen: {"file": "...", "lines": [{"t","c","x","y","w","h"}]} con cajas
// normalizadas 0..1 y y medida desde ARRIBA.
import AppKit
import Foundation
import Vision

for path in CommandLine.arguments.dropFirst() {
  var lines: [[String: Any]] = []
  if let img = NSImage(contentsOfFile: path),
    let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)
  {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    req.recognitionLanguages = ["en-US", "es-ES", "pt-BR", "fr-FR", "de-DE"]
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
    for o in req.results ?? [] {
      guard let c = o.topCandidates(1).first else { continue }
      let b = o.boundingBox
      lines.append([
        "t": c.string, "c": Double(c.confidence),
        "x": Double(b.minX), "y": Double(1 - b.maxY), "w": Double(b.width), "h": Double(b.height),
      ])
    }
  }
  let out: [String: Any] = ["file": path, "lines": lines]
  if let data = try? JSONSerialization.data(withJSONObject: out), let s = String(data: data, encoding: .utf8) {
    print(s)
  }
}
