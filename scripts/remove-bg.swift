#!/usr/bin/env swift
// Remove background from an image using Apple's Vision framework (on-device ML).
// Usage: swift scripts/remove-bg.swift <input> [output.png]
// Requires macOS 14+.

import Foundation
import Vision
import CoreImage
import AppKit

guard CommandLine.arguments.count >= 2 else {
    print("usage: swift remove-bg.swift <input> [output.png]")
    exit(1)
}

let inputPath = CommandLine.arguments[1]
let outputPath = CommandLine.arguments.count >= 3
    ? CommandLine.arguments[2]
    : (inputPath as NSString).deletingPathExtension + ".png"

let inputURL = URL(fileURLWithPath: inputPath)
guard let ciImage = CIImage(contentsOf: inputURL) else {
    print("error: could not load \(inputPath)"); exit(1)
}

// 📖 VNGenerateForegroundInstanceMaskRequest: macOS 14+ subject-lift API.
let request = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(url: inputURL, options: [:])
try handler.perform([request])

guard let result = request.results?.first else {
    print("error: no foreground subject detected"); exit(1)
}

// Get a mask pixel buffer covering all detected instances, then turn it
// into a CIImage we can use as the alpha channel.
let maskPixelBuffer = try result.generateScaledMaskForImage(
    forInstances: result.allInstances, from: handler
)
let maskImage = CIImage(cvPixelBuffer: maskPixelBuffer)

// CIBlendWithMask: foreground = original, background = transparent, mask = subject mask.
let blend = CIFilter(name: "CIBlendWithMask")!
blend.setValue(ciImage, forKey: kCIInputImageKey)
blend.setValue(CIImage.empty(), forKey: kCIInputBackgroundImageKey)
blend.setValue(maskImage, forKey: kCIInputMaskImageKey)
guard let output = blend.outputImage else {
    print("error: blend failed"); exit(1)
}

// Render to PNG via NSBitmapImageRep so we keep the alpha channel.
let context = CIContext()
guard let cgImage = context.createCGImage(output, from: output.extent) else {
    print("error: could not render image"); exit(1)
}
let rep = NSBitmapImageRep(cgImage: cgImage)
guard let pngData = rep.representation(using: .png, properties: [:]) else {
    print("error: could not encode PNG"); exit(1)
}
try pngData.write(to: URL(fileURLWithPath: outputPath))
print("wrote \(outputPath)")
