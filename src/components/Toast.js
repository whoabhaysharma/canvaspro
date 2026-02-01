import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

export default function Toast({ message, type = 'info', onClose, duration = 4000 }) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        const timer = setTimeout(() => {
            onClose();
        }, duration);
        return () => clearTimeout(timer);
    }, [duration, onClose]);

    if (!mounted || typeof document === 'undefined') return null;

    const icons = {
        success: <CheckCircle size={20} className="text-green-400" />,
        error: <AlertCircle size={20} className="text-red-400" />,
        info: <Info size={20} className="text-blue-400" />
    };

    const styles = {
        success: 'bg-green-900',
        error: 'bg-red-900',
        info: 'bg-neutral-900'
    };

    return createPortal(
        <div className={`fixed bottom-6 right-6 z-[9999] flex items-center gap-3 px-6 py-4 rounded-xl shadow-2xl border border-white/20 text-white ${styles[type] || styles.info} animate-in fade-in slide-in-from-bottom-5 duration-300`}>
            <div className="flex-shrink-0">
                {icons[type] || icons.info}
            </div>
            <p className="font-medium text-sm md:text-base">{message}</p>
            <button
                onClick={onClose}
                className="p-1 hover:bg-white/20 rounded-lg transition-colors ml-2 -mr-1 text-white/70 hover:text-white"
            >
                <X size={18} />
            </button>
        </div>,
        document.body
    );
}
