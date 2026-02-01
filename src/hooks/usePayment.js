"use client";

import { useState, useCallback } from 'react';
import { useAuth } from './useAuth';
import { 
    getUserCredits, 
    deductCredits, 
    getUserTransactions 
} from '@/lib/payment';

export function usePayment() {
    const { user } = useAuth();
    const [credits, setCredits] = useState(0);
    const [loading, setLoading] = useState(false);
    const [transactions, setTransactions] = useState([]);

    // Load user credits
    const loadCredits = useCallback(async () => {
        if (!user?.uid) return;
        
        try {
            setLoading(true);
            const userCredits = await getUserCredits(user.uid);
            setCredits(userCredits);
            
            // Dispatch custom event for other components
            window.dispatchEvent(new CustomEvent('creditsUpdated'));
            
            return userCredits;
        } catch (error) {
            console.error('Error loading credits:', error);
            throw error;
        } finally {
            setLoading(false);
        }
    }, [user?.uid]);

    // Use credits (e.g., for AI generation)
    const useCredits = useCallback(async (amount = 1) => {
        if (!user?.uid) {
            throw new Error('User not authenticated');
        }

        try {
            const newCredits = await deductCredits(user.uid, amount);
            setCredits(newCredits);
            
            // Dispatch custom event for other components
            window.dispatchEvent(new CustomEvent('creditsUpdated'));
            
            return newCredits;
        } catch (error) {
            if (error.message === 'Insufficient credits') {
                throw new Error('Insufficient credits. Please purchase more credits to continue.');
            }
            console.error('Error using credits:', error);
            throw error;
        }
    }, [user?.uid]);

    // Load transaction history
    const loadTransactions = useCallback(async (limit = 10) => {
        if (!user?.uid) return;
        
        try {
            setLoading(true);
            const userTransactions = await getUserTransactions(user.uid, limit);
            setTransactions(userTransactions);
            return userTransactions;
        } catch (error) {
            console.error('Error loading transactions:', error);
            throw error;
        } finally {
            setLoading(false);
        }
    }, [user?.uid]);

    // Check if user has enough credits
    const hasCredits = useCallback((requiredCredits = 1) => {
        return credits >= requiredCredits;
    }, [credits]);

    // Refresh all data
    const refresh = useCallback(async () => {
        await Promise.all([
            loadCredits(),
            loadTransactions()
        ]);
    }, [loadCredits, loadTransactions]);

    return {
        credits,
        loading,
        transactions,
        loadCredits,
        useCredits,
        loadTransactions,
        hasCredits,
        refresh,
        user
    };
}