"use client";

import { useState, useEffect } from 'react';
import { getUserCredits } from '@/lib/payment';
import { useAuth } from '@/hooks/useAuth';
import { isAdmin } from '@/lib/payment';
import { CreditCard, Plus } from 'lucide-react';

export default function CreditsDisplay({ onBuyCredits, showAdminButton = false, className = "" }) {
    const { user } = useAuth();
    const [credits, setCredits] = useState(0);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user?.uid) {
            loadCredits();
        }
    }, [user]);

    const loadCredits = async () => {
        try {
            setLoading(true);
            const userCredits = await getUserCredits(user.uid);
            setCredits(userCredits);
        } catch (error) {
            console.error('Error loading credits:', error);
        } finally {
            setLoading(false);
        }
    };

    // Refresh credits when called externally
    useEffect(() => {
        const refreshCredits = () => {
            if (user?.uid) {
                loadCredits();
            }
        };

        // Listen for custom events to refresh credits
        window.addEventListener('creditsUpdated', refreshCredits);
        
        return () => {
            window.removeEventListener('creditsUpdated', refreshCredits);
        };
    }, [user]);

    if (!user) {
        return null;
    }

    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <div className="flex items-center gap-2 px-3 py-2 bg-white/5 rounded-lg border border-white/10">
                <CreditCard className="w-4 h-4 text-indigo-400" />
                <span className="text-sm font-medium text-white">
                    {loading ? (
                        <div className="w-8 h-4 bg-white/10 rounded animate-pulse"></div>
                    ) : (
                        credits
                    )}
                </span>
                <span className="text-xs text-neutral-400">credits</span>
            </div>
            
            {showAdminButton && (
                <button
                    onClick={onBuyCredits}
                    className="flex items-center gap-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium text-white transition-colors"
                    title="Get more credits"
                >
                    <Plus className="w-4 h-4" />
                    <span>Get</span>
                </button>
            )}
        </div>
    );
}

// Utility function to dispatch credits updated event
export function dispatchCreditsUpdated() {
    window.dispatchEvent(new CustomEvent('creditsUpdated'));
}