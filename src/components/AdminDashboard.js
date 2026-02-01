"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isAdmin, addCreditsToUserByEmail, getAllUsers, getUserTransactions, revertTransaction } from '@/lib/payment';
import { dispatchCreditsUpdated } from './CreditsDisplay';
import { X, Plus, Users, CreditCard, Search, UserPlus, Gift, LogOut, History, RotateCcw } from 'lucide-react';
import Image from 'next/image';

export default function AdminDashboard() {
    const { user, logout } = useAuth();
    const [activeTab, setActiveTab] = useState('add-credits');
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // Transaction View State
    const [selectedUser, setSelectedUser] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [loadingTransactions, setLoadingTransactions] = useState(false);

    // Add credits form
    const [userEmail, setUserEmail] = useState('');
    const [creditsToAdd, setCreditsToAdd] = useState('');
    const [reason, setReason] = useState('');

    // User search
    const [searchTerm, setSearchTerm] = useState('');

    // Load users if on manage-users tab
    useEffect(() => {
        if (activeTab === 'manage-users') {
            loadUsers();
        }
    }, [activeTab]);

    const loadUsers = async () => {
        try {
            setLoading(true);
            setError(null);
            const allUsers = await getAllUsers();
            setUsers(allUsers);
        } catch (err) {
            console.error('Failed to load users:', err);
            setError('Failed to load users: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddCredits = async (e) => {
        e.preventDefault();
        if (!userEmail || !creditsToAdd) {
            setError('Please fill in all required fields');
            return;
        }

        try {
            setLoading(true);
            setError(null);

            const result = await addCreditsToUserByEmail(
                userEmail.trim(),
                parseInt(creditsToAdd),
                reason || 'Admin credit addition'
            );

            setSuccess(`Successfully added ${creditsToAdd} credits to ${userEmail}. New balance: ${result.newCredits}`);
            setUserEmail('');
            setCreditsToAdd('');
            setReason('');

            // Dispatch event to refresh everyone's view (though admin won't see credits header)
            dispatchCreditsUpdated();

            if (activeTab === 'manage-users') {
                loadUsers();
            }
            if (selectedUser && selectedUser.email === userEmail.trim()) {
                viewTransactions(selectedUser); // Refresh transactions if modal is open for this user
            }
        } catch (err) {
            setError('Failed to add credits: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const viewTransactions = async (targetUser) => {
        setSelectedUser(targetUser);
        setLoadingTransactions(true);
        try {
            const txs = await getUserTransactions(targetUser.id);
            // Normalize legacy data client-side for immediate fix
            const normalizedTxs = txs.map(tx => ({
                ...tx,
                amount: tx.amount !== undefined ? tx.amount : tx.credits
            }));
            setTransactions(normalizedTxs);
        } catch (err) {
            setError("Failed to load transactions: " + err.message);
        } finally {
            setLoadingTransactions(false);
        }
    };

    const handleRevert = async (txId) => {
        if (!confirm("Are you sure you want to revert this transaction? This action cannot be undone.")) return;

        try {
            setLoadingTransactions(true);
            await revertTransaction(txId);
            setSuccess("Transaction reverted successfully.");
            // Refresh
            if (activeTab === 'manage-users') loadUsers();
            if (selectedUser) viewTransactions(selectedUser);
        } catch (err) {
            setError("Failed to revert: " + err.message);
        } finally {
            setLoadingTransactions(false);
        }
    };

    const closeTransactionModal = () => {
        setSelectedUser(null);
        setTransactions([]);
    };

    const filteredUsers = users.filter(user =>
        user.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (timestamp) => {
        if (!timestamp) return 'N/A';
        // Handle Firestore Timestamp or ISO string
        const date = timestamp.seconds ? new Date(timestamp.seconds * 1000) : new Date(timestamp);
        return date.toLocaleString(); // Detail date and time
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white">
            {/* Navbar */}
            <nav className="border-b border-white/10 bg-neutral-900/50 backdrop-blur-md sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                                <span className="font-bold text-white">V</span>
                            </div>
                            <span className="font-bold text-xl tracking-tight">Vakeel Admin</span>
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="text-sm text-neutral-400">{user?.email}</span>
                            <button
                                onClick={logout}
                                className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-white transition-colors"
                                title="Sign Out"
                            >
                                <LogOut className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Stats / Header */}
                <div className="mb-8">
                    <h1 className="text-3xl font-bold mb-2">Dashboard</h1>
                    <p className="text-neutral-400">Manage your application users and credits.</p>
                </div>

                {/* Main Content Area */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    {/* Sidebar Navigation */}
                    <div className="lg:col-span-1 space-y-2">
                        <button
                            onClick={() => setActiveTab('add-credits')}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'add-credits'
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                                : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                                }`}
                        >
                            <Gift className="w-5 h-5" />
                            <span className="font-medium">Add Credits</span>
                        </button>
                        <button
                            onClick={() => setActiveTab('manage-users')}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'manage-users'
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                                : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                                }`}
                        >
                            <Users className="w-5 h-5" />
                            <span className="font-medium">Manage Users</span>
                        </button>
                    </div>

                    {/* Content Panel */}
                    <div className="lg:col-span-3">
                        <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 shadow-xl relative">
                            {/* Messages */}
                            {error && (
                                <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3">
                                    <div className="w-2 h-2 rounded-full bg-red-500"></div>
                                    <p className="text-red-400 text-sm font-medium">{error}</p>
                                </div>
                            )}

                            {success && (
                                <div className="mb-6 p-4 bg-green-500/10 border border-green-500/20 rounded-xl flex items-center gap-3">
                                    <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                    <p className="text-green-400 text-sm font-medium">{success}</p>
                                </div>
                            )}

                            {/* Views */}
                            {activeTab === 'add-credits' && (
                                <div className="max-w-xl">
                                    <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                                        <Plus className="w-5 h-5 text-indigo-400" />
                                        Add Credits
                                    </h2>
                                    <form onSubmit={handleAddCredits} className="space-y-6">
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-300 mb-2">User Email</label>
                                            <input
                                                type="email"
                                                value={userEmail}
                                                onChange={(e) => setUserEmail(e.target.value)}
                                                className="w-full p-3 bg-black/50 border border-white/10 rounded-xl text-white focus:border-indigo-500 outline-none transition-colors"
                                                placeholder="user@example.com"
                                                required
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-300 mb-2">Amount</label>
                                            <div className="relative">
                                                <CreditCard className="absolute left-3 top-3.5 w-5 h-5 text-neutral-500" />
                                                <input
                                                    type="number"
                                                    value={creditsToAdd}
                                                    onChange={(e) => setCreditsToAdd(e.target.value)}
                                                    className="w-full pl-10 pr-3 py-3 bg-black/50 border border-white/10 rounded-xl text-white focus:border-indigo-500 outline-none transition-colors"
                                                    placeholder="100"
                                                    min="1"
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-300 mb-2">Reason (Optional)</label>
                                            <input
                                                type="text"
                                                value={reason}
                                                onChange={(e) => setReason(e.target.value)}
                                                className="w-full p-3 bg-black/50 border border-white/10 rounded-xl text-white focus:border-indigo-500 outline-none transition-colors"
                                                placeholder="e.g., 'Compensation for bug', 'Welcome bonus'"
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={loading}
                                            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-semibold text-white transition-all shadow-lg shadow-indigo-500/20"
                                        >
                                            {loading ? 'Processing...' : 'Add Credits'}
                                        </button>
                                    </form>
                                </div>
                            )}

                            {activeTab === 'manage-users' && (
                                <div>
                                    <div className="flex items-center justify-between mb-6">
                                        <h2 className="text-xl font-bold flex items-center gap-2">
                                            <Users className="w-5 h-5 text-indigo-400" />
                                            Active Users
                                        </h2>
                                        <div className="relative">
                                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-neutral-500" />
                                            <input
                                                type="text"
                                                placeholder="Search users..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-9 pr-4 py-2 bg-black/50 border border-white/10 rounded-lg text-sm text-white focus:border-indigo-500 outline-none"
                                            />
                                        </div>
                                    </div>

                                    {loading ? (
                                        <div className="text-center py-12 text-neutral-500">Loading users...</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {filteredUsers.map((u) => (
                                                <div key={u.id} className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-xl hover:border-white/10 transition-colors">
                                                    <div>
                                                        <div className="font-medium text-white">{u.email}</div>
                                                        <div className="text-xs text-neutral-500">Joined: {formatDate(u.createdAt)}</div>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <div className="text-right">
                                                            <div className="text-sm font-bold text-indigo-400">{u.credits} Credits</div>
                                                            <div className="text-xs text-neutral-500">{u.role || 'User'}</div>
                                                        </div>
                                                        <button
                                                            onClick={() => viewTransactions(u)}
                                                            className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-white transition-colors"
                                                            title="View Transactions"
                                                        >
                                                            <History className="w-5 h-5" />
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setUserEmail(u.email);
                                                                setActiveTab('add-credits');
                                                            }}
                                                            className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-white transition-colors"
                                                            title="Add Credits"
                                                        >
                                                            <Plus className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Transaction History Modal */}
                {selectedUser && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                        <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-3xl max-h-[80vh] flex flex-col shadow-2xl">
                            <div className="p-6 border-b border-white/10 flex items-center justify-between">
                                <div>
                                    <h3 className="text-xl font-bold text-white">Transaction History</h3>
                                    <p className="text-neutral-400 text-sm">{selectedUser.email}</p>
                                </div>
                                <button onClick={closeTransactionModal} className="p-2 hover:bg-white/10 rounded-lg">
                                    <X className="w-6 h-6 text-white" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6">
                                {loadingTransactions ? (
                                    <div className="text-center py-12">
                                        <div className="w-8 h-8 border-2 border-white/20 border-t-indigo-500 rounded-full animate-spin mx-auto mb-4"></div>
                                        <p className="text-neutral-400">Loading transactions...</p>
                                    </div>
                                ) : transactions.length > 0 ? (
                                    <div className="space-y-3">
                                        {transactions.map((tx) => (
                                            <div key={tx.id} className={`p-4 rounded-xl border ${tx.reverted ? 'bg-red-500/5 border-red-500/20' : 'bg-white/5 border-white/5'} flex items-center justify-between`}>
                                                <div>
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className={`text-sm font-bold uppercase tracking-wider px-2 py-0.5 rounded ${tx.type === 'usage' ? 'bg-blue-500/20 text-blue-400' :
                                                            tx.type === 'refund' ? 'bg-green-500/20 text-green-400' :
                                                                tx.type === 'reversal' ? 'bg-orange-500/20 text-orange-400' :
                                                                    'bg-neutral-500/20 text-neutral-400'
                                                            }`}>
                                                            {tx.type}
                                                        </span>
                                                        {tx.reverted && <span className="text-xs bg-red-500 text-white px-2 py-0.5 rounded">REVERTED</span>}
                                                    </div>
                                                    <p className="text-neutral-300 text-sm mb-1">{tx.description}</p>
                                                    <p className="text-xs text-neutral-500">{formatDate(tx.createdAt)}</p>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    <span className={`text-lg font-bold ${tx.type === 'usage' ? 'text-white' : 'text-green-400'
                                                        }`}>
                                                        {tx.type === 'usage' || tx.amount < 0 ? '-' : '+'}{Math.abs(tx.amount)}
                                                    </span>

                                                    {/* Revert Button - Only for valid transactions */}
                                                    {!tx.reverted && tx.type !== 'reversal' && (
                                                        <button
                                                            onClick={() => handleRevert(tx.id)}
                                                            className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-red-400 transition-colors"
                                                            title="Revert Transaction"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center py-12 text-neutral-500">
                                        No transactions found.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
