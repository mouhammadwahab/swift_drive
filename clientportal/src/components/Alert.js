/**
 * Alert Component
 * Shows messages with different severity levels
 */

'use client';

import React, { useEffect, useState } from 'react';

export function Alert({
  message,
  type = 'info',
  onClose,
  autoClose = true,
  duration = 5000,
}) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (autoClose && duration > 0) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        onClose?.();
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [autoClose, duration, onClose]);

  if (!isVisible) return null;

  const styles = {
    success:
      'bg-green-50 border-l-4 border-green-400 text-green-700 p-4 mb-4 rounded',
    error:
      'bg-red-50 border-l-4 border-red-400 text-red-700 p-4 mb-4 rounded',
    warning:
      'bg-yellow-50 border-l-4 border-yellow-400 text-yellow-700 p-4 mb-4 rounded',
    info: 'bg-blue-50 border-l-4 border-blue-400 text-blue-700 p-4 mb-4 rounded',
  };

  return (
    <div className={styles[type]}>
      <div className="flex justify-between items-center">
        <p>{message}</p>
        <button
          onClick={() => {
            setIsVisible(false);
            onClose?.();
          }}
          className="ml-4 text-xl font-bold"
        >
          ×
        </button>
      </div>
    </div>
  );
}
