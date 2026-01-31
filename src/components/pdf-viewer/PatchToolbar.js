import { SlidersHorizontal, X } from "lucide-react";

export default function PatchToolbar({ activePatch, onUpdate, onClose }) {
    if (!activePatch) return null;

    const filters = activePatch.filters || {
        opacity: 100,
        brightness: 100,
        contrast: 100,
        blur: 0,
        noise: 0
    };

    const handleChange = (key, value) => {
        onUpdate(activePatch.id, {
            filters: {
                ...filters,
                [key]: parseFloat(value)
            }
        });
    };

    return (
        <div className="w-80 bg-neutral-900 border-l border-white/10 p-4 flex flex-col gap-4 overflow-y-auto shrink-0 z-40 transition-all duration-300">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs uppercase tracking-wider">
                    <SlidersHorizontal size={14} />
                    <span>Patch Settings</span>
                </div>
                <button onClick={onClose} className="text-neutral-500 hover:text-white transition-colors">
                    <X size={14} />
                </button>
            </div>

            <div className="space-y-3">
                {/* Opacity */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Opacity</span>
                        <span>{filters.opacity}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={filters.opacity}
                        onChange={(e) => handleChange('opacity', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Brightness */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Brightness</span>
                        <span>{filters.brightness}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="200"
                        value={filters.brightness}
                        onChange={(e) => handleChange('brightness', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Contrast */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Contrast</span>
                        <span>{filters.contrast}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="200"
                        value={filters.contrast}
                        onChange={(e) => handleChange('contrast', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Blur */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Blur</span>
                        <span>{filters.blur}px</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="5"
                        step="0.1"
                        value={filters.blur}
                        onChange={(e) => handleChange('blur', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Smooth Edges (Feather) */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Smooth Edges</span>
                        <span>{filters.feather || 0}px</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="20"
                        step="1"
                        value={filters.feather || 0}
                        onChange={(e) => handleChange('feather', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Noise */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Noise</span>
                        <span>{filters.noise}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={filters.noise}
                        onChange={(e) => handleChange('noise', e.target.value)}
                        className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                </div>

                {/* Blend Mode */}
                <div className="space-y-1">
                    <div className="flex justify-between text-xs text-neutral-400">
                        <span>Blend Mode</span>
                    </div>
                    <select
                        value={filters.blendMode || 'normal'}
                        onChange={(e) => handleChange('blendMode', e.target.value)}
                        className="w-full bg-neutral-800 text-white text-xs rounded-lg p-2 border border-neutral-700 focus:border-indigo-500 focus:outline-none"
                    >
                        <option value="normal">Normal</option>
                        <option value="multiply">Multiply</option>
                        <option value="screen">Screen</option>
                        <option value="overlay">Overlay</option>
                        <option value="darken">Darken</option>
                        <option value="lighten">Lighten</option>
                    </select>
                </div>
            </div>
        </div>
    );
}
