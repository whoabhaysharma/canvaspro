import { useRef } from "react";
import { Page } from "react-pdf";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import MoveablePatch from "./MoveablePatch";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// --- SortablePage Component ---
export default function SortablePage({
    pageNumber,
    scale,
    renderScale,
    patches,
    onPatchDelete,
    onPatchUpdate,
    onLoadSuccess,
    pageDims,
    activePatchId,
    onPatchSelect
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: pageNumber,
    });

    // Compensate for parent scale transform
    const compensatedTransform = transform ? {
        ...transform,
        x: transform.x / scale,
        y: transform.y / scale,
        scaleX: transform.scaleX || 1,
        scaleY: transform.scaleY || 1,
    } : null;

    const style = {
        transform: CSS.Transform.toString(compensatedTransform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 50 : 1,
    };

    const pageRef = useRef(null);

    return (
        <div
            ref={setNodeRef}
            style={{ ...style, width: 'fit-content' }}
            className="relative flex flex-col items-center gap-3 group shrink-0 pb-12"
        >
            <div
                {...attributes}
                {...listeners}
                className="absolute -top-4 left-1/2 -translate-x-1/2 p-2 bg-neutral-800 rounded-lg cursor-grab active:cursor-grabbing text-neutral-400 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity z-30 shadow-lg border border-white/10"
                style={{
                    transform: `translateX(-50%)`,
                    transformOrigin: 'center top'
                }}
            >
                <GripVertical size={16} />
            </div>

            <div
                className="relative shadow-2xl bg-white select-none overflow-hidden"
                ref={pageRef}
                style={{
                    width: pageDims?.[pageNumber]?.width ? Math.ceil(pageDims[pageNumber].width) : 'auto',
                    height: pageDims?.[pageNumber]?.height ? Math.ceil(pageDims[pageNumber].height) : 'auto',
                }}
            >
                <div
                    style={{
                        transform: `scale(${1 / renderScale})`,
                        transformOrigin: 'top left',
                        width: pageDims?.[pageNumber]?.width ? Math.ceil(pageDims[pageNumber].width * renderScale) : 'auto',
                        height: pageDims?.[pageNumber]?.height ? Math.ceil(pageDims[pageNumber].height * renderScale) : 'auto',
                    }}
                >
                    <Page
                        pageNumber={pageNumber}
                        scale={renderScale}
                        className="origin-top-left block"
                        loading={null}
                        renderTextLayer={false}
                        renderAnnotationLayer={false}
                        onLoadSuccess={(page) => {
                            const viewport = page.getViewport({ scale: 1 });
                            if (
                                !pageDims?.[pageNumber] ||
                                pageDims[pageNumber].width !== viewport.width ||
                                pageDims[pageNumber].height !== viewport.height
                            ) {
                                onLoadSuccess(page, viewport.width, viewport.height);
                            }
                        }}
                        canvasProps={{
                            style: {
                                imageRendering: 'crisp-edges',
                                width: '100%',
                                height: '100%',
                            }
                        }}
                    />
                </div>

                {patches.filter(p => p.page === pageNumber).map(patch => (
                    <MoveablePatch
                        key={patch.id}
                        patch={patch}
                        renderScale={1}
                        scale={scale}
                        onUpdate={onPatchUpdate}
                        onDelete={onPatchDelete}
                        isActive={patch.id === activePatchId}
                        onSelect={onPatchSelect}
                    />
                ))}
            </div>

            <div
                className="text-xs font-medium text-neutral-500 font-mono bg-neutral-900/50 px-2 py-1 rounded"
                style={{
                    transformOrigin: 'center top'
                }}
            >
                Page {pageNumber}
            </div>
        </div >
    );
}
