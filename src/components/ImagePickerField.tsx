import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Upload } from 'lucide-react';
import { cn } from '../utils/cn';

const PRESET_IMAGES = [
  {
    label: 'Nyama Platter',
    url: '/src/assets/images/dish_nyama_platter_1797331221184.jpg',
  },
  {
    label: 'Smash Burger',
    url: '/src/assets/images/dish_wagyu_burger_1797331221385.jpg',
  },
  {
    label: 'Wood-Fired Pizza',
    url: '/src/assets/images/dish_woodfired_pizza_1797331223362.jpg',
  },
  {
    label: 'Peri Chicken Bowl',
    url: '/src/assets/images/dish_peri_chicken_bowl_1797331221829.jpg',
  },
  {
    label: 'Coastal Feast',
    url: '/src/assets/images/hero_nairobi_feast_1797331222680.jpg',
  },
  {
    label: 'Dessert & Spritz',
    url: '/src/assets/images/dish_artisanal_dessert_drink_1797331224695.jpg',
  },
];

interface ImagePickerFieldProps {
  value: string;
  onChange: (nextUrl: string) => void;
  authToken: string | null;
  label?: string;
  onError?: (msg: string) => void;
}

export function ImagePickerField({
  value,
  onChange,
  authToken,
  label = 'Dish / Kitchen Image',
  onError,
}: ImagePickerFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onError?.('Please choose a PNG, JPEG, or WEBP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onError?.('Please choose an image smaller than 2 MB.');
      return;
    }
    if (!authToken) {
      onError?.('Operator session required to upload images.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/uploads/image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Image upload failed.');
      }
      onChange(data.imageUrl);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#141413]">{label}</label>
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="w-16 h-16 rounded-xl border border-[#E6E4DF] bg-[#F2EFE9] overflow-hidden shrink-0 flex items-center justify-center">
          {value ? (
            <img src={value} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#8C8881]" />
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Paste https:// image URL or upload file..."
              className="flex-1 min-w-[180px] rounded-xl border border-[#E6E4DF] bg-white px-3 py-2 text-xs text-[#141413]"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="px-3 py-2 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A00D]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#E5A00D]" />
              )}
              <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_IMAGES.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => onChange(preset.url)}
                className={cn(
                  'px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer',
                  value === preset.url
                    ? 'border-[#141413] bg-[#141413] text-[#FAF9F6]'
                    : 'border-[#E6E4DF] bg-[#FAF9F6] text-[#5C5A55] hover:border-[#141413]',
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
