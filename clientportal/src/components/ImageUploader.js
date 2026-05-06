/**
 * Image Uploader Component
 * Handles multi-image selection and preview
 */

'use client';

import React, { useRef, useState } from 'react';
import { Button } from './Button';

export function ImageUploader({ onFilesSelected, maxFiles = 10 }) {
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [errors, setErrors] = useState([]);

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const newErrors = [];
    const validFiles = [];

    // Validate files
    files.forEach((file) => {
      // Check file type
      if (!file.type.startsWith('image/')) {
        newErrors.push(`${file.name} is not an image`);
        return;
      }

      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        newErrors.push(`${file.name} is larger than 5MB`);
        return;
      }

      validFiles.push(file);
    });

    // Check total count
    if (selectedFiles.length + validFiles.length > maxFiles) {
      newErrors.push(`Maximum ${maxFiles} images allowed`);
      validFiles.splice(0, validFiles.length - (maxFiles - selectedFiles.length));
    }

    // Update state
    const updatedFiles = [...selectedFiles, ...validFiles];
    setSelectedFiles(updatedFiles);
    setErrors(newErrors);
    onFilesSelected(updatedFiles);

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeFile = (index) => {
    const updatedFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(updatedFiles);
    onFilesSelected(updatedFiles);
  };

  return (
    <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 bg-gray-50">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Upload button */}
      <Button
        variant="primary"
        onClick={() => fileInputRef.current?.click()}
        type="button"
      >
        + Add Images
      </Button>

      {/* Error messages */}
      {errors.length > 0 && (
        <div className="mt-2">
          {errors.map((error, idx) => (
            <p key={idx} className="text-red-500 text-sm">
              {error}
            </p>
          ))}
        </div>
      )}

      {/* Selected files preview */}
      {selectedFiles.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium text-gray-700 mb-2">
            {selectedFiles.length}/{maxFiles} images selected
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {selectedFiles.map((file, idx) => (
              <div
                key={idx}
                className="relative bg-white rounded-lg overflow-hidden shadow"
              >
                {/* Preview */}
                <img
                  src={URL.createObjectURL(file)}
                  alt={file.name}
                  className="w-full h-24 object-cover"
                />

                {/* File name */}
                <p className="text-xs px-2 py-1 truncate text-gray-600">
                  {file.name}
                </p>

                {/* Remove button */}
                <button
                  onClick={() => removeFile(idx)}
                  className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm hover:bg-red-600"
                  type="button"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
