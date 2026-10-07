import React, { useState, useRef } from 'react';
import { Image as ImageIcon, Upload, Link as LinkIcon, X, Check, Eye } from 'lucide-react';

interface ImageAttachmentUploaderProps {
  imageUrl?: string;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  placeholderUrl?: string;
}

export const ImageAttachmentUploader: React.FC<ImageAttachmentUploaderProps> = ({
  imageUrl = '',
  onChange,
  label = 'Lampirkan Gambar (Opsional)',
  helperText = 'Mendukung format JPG, PNG, WebP, GIF. Gambar akan otomatis dioptimalkan agar ringan.',
  placeholderUrl = 'https://example.com/gambar-soal.png',
}) => {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [urlInput, setUrlInput] = useState(imageUrl.startsWith('http') ? imageUrl : '');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processAndOptimizeImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Mohon pilih berkas gambar yang valid (JPG, PNG, WebP, GIF)');
      return;
    }

    setIsProcessing(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 1200;
          const maxHeight = 1200;
          let width = img.width;
          let height = img.height;

          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const optimizedBase64 = canvas.toDataURL('image/jpeg', 0.82);
            onChange(optimizedBase64);
          } else {
            onChange(dataUrl);
          }
        } catch {
          onChange(dataUrl);
        } finally {
          setIsProcessing(false);
        }
      };
      img.onerror = () => {
        setIsProcessing(false);
        onChange(dataUrl);
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setIsProcessing(false);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processAndOptimizeImage(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processAndOptimizeImage(file);
    }
  };

  const handleApplyUrl = () => {
    if (urlInput.trim()) {
      onChange(urlInput.trim());
    }
  };

  const handleRemoveImage = () => {
    onChange('');
    setUrlInput('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block font-bold text-slate-700 text-xs flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
          {label}
        </label>
        {!imageUrl && (
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`px-2 py-0.5 rounded-md transition ${
                mode === 'upload' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Unggah File
            </button>
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`px-2 py-0.5 rounded-md transition ${
                mode === 'url' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              URL Link
            </button>
          </div>
        )}
      </div>

      {imageUrl ? (
        <div className="relative group p-2.5 bg-slate-50 border border-indigo-200 rounded-2xl flex items-center gap-3">
          <div className="relative w-20 h-16 sm:w-24 sm:h-20 rounded-xl overflow-hidden bg-slate-200 border border-slate-300 shrink-0 flex items-center justify-center">
            <img
              src={imageUrl}
              alt="Lampiran"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-pointer"
              onClick={() => setShowFullPreview(true)}
            />
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <div className="flex items-center gap-1.5 text-emerald-700 font-bold mb-0.5">
              <Check className="w-3.5 h-3.5" />
              <span>Gambar Berhasil Dilampirkan</span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {imageUrl.startsWith('data:') ? 'Berkas Lokal (Base64 Otomatis Dioptimalkan)' : imageUrl}
            </p>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => setShowFullPreview(true)}
                className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
              >
                <Eye className="w-3 h-3 text-indigo-600" />
                Lihat Ukuran Penuh
              </button>
              <button
                type="button"
                onClick={handleRemoveImage}
                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
              >
                <X className="w-3 h-3 text-rose-600" />
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : mode === 'upload' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`p-3.5 border-2 border-dashed rounded-2xl text-center cursor-pointer transition ${
            isProcessing
              ? 'border-indigo-400 bg-indigo-50/50'
              : 'border-slate-300 hover:border-indigo-400 bg-slate-50/60 hover:bg-indigo-50/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <div className="flex flex-col items-center justify-center gap-1">
            <div className="p-2 rounded-xl bg-indigo-100/70 text-indigo-700">
              <Upload className="w-4 h-4" />
            </div>
            <div className="text-xs font-bold text-slate-700">
              {isProcessing ? 'Mengompres gambar...' : 'Klik untuk memilih gambar atau seret file ke sini'}
            </div>
            <p className="text-[10px] text-slate-400">{helperText}</p>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <LinkIcon className="w-3.5 h-3.5" />
            </div>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={placeholderUrl}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white"
            />
          </div>
          <button
            type="button"
            onClick={handleApplyUrl}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs shrink-0"
          >
            Terapkan
          </button>
        </div>
      )}

      {/* Modal Preview Full Image */}
      {showFullPreview && imageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowFullPreview(false)}
        >
          <div className="relative max-w-3xl max-h-[90vh] bg-white rounded-2xl p-2 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowFullPreview(false)}
              className="absolute top-3 right-3 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={imageUrl}
              alt="Lampiran Penuh"
              className="max-h-[80vh] w-auto object-contain mx-auto rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
