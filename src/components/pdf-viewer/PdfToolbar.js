import { ZoomIn, ZoomOut, Download, Loader2, X } from "lucide-react";

export default function PdfToolbar({
    file,
    viewState,
    setViewState,
    isExporting,
    handleExportPdf,
    setFile
}) {
    if (!file) return null;

    return (
        <div className="h-14 bg-neutral-900 border-b border-white/5 flex items-center justify-between px-4 shrink-0 z-50">
            <div className="flex items-center gap-3">
                <span className="font-bold text-white">Vakeel<span className="text-indigo-400">.ai</span></span>
                <span className="text-sm text-neutral-500 pl-3 border-l border-white/10">{file.name}</span>
            </div>

            <div className="flex items-center gap-4">
                <div className="flex items-center bg-neutral-800 rounded-lg p-1 gap-1">
                    <button onClick={() => setViewState(s => ({ ...s, scale: Math.max(0.1, s.scale - 0.1) }))} className="p-1.5 hover:bg-neutral-700 rounded text-neutral-400">
                        <ZoomOut size={16} />
                    </button>
                    <span className="text-xs font-mono w-12 text-center text-neutral-300">{Math.round(viewState.scale * 100)}%</span>
                    <button onClick={() => setViewState(s => ({ ...s, scale: Math.min(5, s.scale + 0.1) }))} className="p-1.5 hover:bg-neutral-700 rounded text-neutral-400">
                        <ZoomIn size={16} />
                    </button>
                </div>

                <button
                    onClick={handleExportPdf}
                    disabled={isExporting}
                    className="bg-white text-black px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-neutral-200 flex items-center gap-2"
                >
                    {isExporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    Export
                </button>

                <button onClick={() => setFile(null)} className="p-1.5 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 rounded-lg">
                    <X size={16} />
                </button>
            </div>
        </div>
    );
}
