"use client";

import { useState, useEffect } from 'react';
import { getMyTransactions } from '@/lib/payment';
import {
    X, ArrowUpRight, ArrowDownLeft, RotateCcw,
    Calendar, CheckCircle2, XCircle
} from 'lucide-react';

export default function TransactionHistoryModal({ isOpen, onClose, userEmail }) {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Pagination
    const [pageTokens, setPageTokens] = useState([null]);
    const [currentPage, setCurrentPage] = useState(0);
    const [hasNextPage, setHasNextPage] = useState(false);

    useEffect(() => {
        if (isOpen) {
            loadTransactions(0);
        } else {
            // Reset state on close
            setTransactions([]);
            setPageTokens([null]);
            setCurrentPage(0);
        }
    }, [isOpen]);

    const loadTransactions = async (pageIndex = 0) => {
        try {
            setLoading(true);
            setError(null);

            const token = pageTokens[pageIndex];
            const data = await getMyTransactions(10, token);

            setTransactions(data.transactions || []);
            setHasNextPage(!!data.nextPageToken);

            if (data.nextPageToken) {
                setPageTokens(prev => {
                    const newTokens = [...prev];
                    if (newTokens.length <= pageIndex + 1) {
                        newTokens[pageIndex + 1] = data.nextPageToken;
                    }
                    return newTokens;
                });
            }
        } catch (err) {
            setError("Failed to load history: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (direction) => {
        if (direction === 'next' && hasNextPage) {
            const newPage = currentPage + 1;
            setCurrentPage(newPage);
            loadTransactions(newPage);
        } else if (direction === 'prev' && currentPage > 0) {
            const newPage = currentPage - 1;
            setCurrentPage(newPage);
            loadTransactions(newPage);
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        return new Date(dateString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-[#111] border border-white/10 w-full max-w-xl rounded-2xl shadow-2xl flex flex-col max-h-[80vh]">
                {/* Header */}
                <div className="p-6 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                    <div>
                        <h3 className="text-xl font-bold text-white">Transaction History</h3>
                        <p className="text-sm text-neutral-400">Track your credits and usage</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-white/10 rounded-full transition-colors text-neutral-400 hover:text-white"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto min-h-[300px] p-4">
                    {loading ? (
                        <div className="h-full flex flex-col items-center justify-center space-y-3 opacity-50">
                            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                            <p className="text-sm text-neutral-400">Loading your history...</p>
                        </div>
                    ) : error ? (
                        <div className="h-full flex flex-col items-center justify-center text-center p-6">
                            <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mb-4">
                                <XCircle className="text-red-400" size={24} />
                            </div>
                            <p className="text-red-400 font-medium mb-2">{error}</p>
                            <button onClick={() => loadTransactions(currentPage)} className="text-sm text-white underline hover:text-indigo-400">Try Again</button>
                        </div>
                    ) : transactions.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center">
                                <Calendar className="text-neutral-600" size={32} />
                            </div>
                            <div>
                                <p className="text-neutral-300 font-medium">No transactions yet</p>
                                <p className="text-neutral-500 text-sm max-w-xs mx-auto mt-1">
                                    Your credit additions and usage will appear here once you start using the app.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {transactions.map((tx) => (
                                <div key={tx.id} className="p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition-colors flex items-center justify-between group">
                                    <div className="flex items-center gap-4">
                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${tx.type === 'usage' ? 'bg-indigo-500/10 text-indigo-400' :
                                                tx.reverted ? 'bg-red-500/10 text-red-400' :
                                                    'bg-green-500/10 text-green-400'
                                            }`}>
                                            {tx.reverted ? <RotateCcw size={18} /> :
                                                tx.type === 'usage' ? <ArrowUpRight size={18} /> :
                                                    <ArrowDownLeft size={18} />}
                                        </div>
                                        <div>
                                            <p className="font-medium text-sm text-neutral-200">
                                                {tx.description || (tx.type === 'usage' ? 'Image Generation' : 'Credits Added')}
                                            </p>
                                            <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                                                {formatDate(tx.createdAt)}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className={`font-mono font-bold text-sm ${tx.type === 'usage' ? 'text-neutral-400' : 'text-green-400'
                                            }`}>
                                            {tx.type === 'usage' ? '-' : '+'}{Math.abs(tx.amount)}
                                        </p>
                                        {tx.reverted && (
                                            <span className="text-[10px] uppercase font-bold text-red-500 tracking-wider">Reverted</span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer / Pagination */}
                <div className="p-4 border-t border-white/5 bg-white/[0.02] flex items-center justify-between">
                    <button
                        onClick={() => handlePageChange('prev')}
                        disabled={currentPage === 0 || loading}
                        className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                        Previous
                    </button>
                    <span className="text-xs font-mono text-neutral-600">Page {currentPage + 1}</span>
                    <button
                        onClick={() => handlePageChange('next')}
                        disabled={!hasNextPage || loading}
                        className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}
