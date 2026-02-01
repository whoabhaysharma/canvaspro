"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isAdmin, addCreditsToUserByEmail, getAllUsers, getUserTransactions, revertTransaction } from '@/lib/payment';
import { dispatchCreditsUpdated } from './CreditsDisplay';
import {
    X, Plus, Users, CreditCard, Search, Gift, LogOut, History,
    RotateCcw, LayoutDashboard, ChevronRight, Settings, Bell,
    MoreVertical, ArrowUpRight, ArrowDownLeft, Wallet
} from 'lucide-react';

export default function AdminDashboard() {
    const { user, logout } = useAuth();
    const [activeTab, setActiveTab] = useState('overview');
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

    // Pagination State
    const [usersPageTokens, setUsersPageTokens] = useState([null]); // Array of tokens, index 0 is always null
    const [currentUsersPage, setCurrentUsersPage] = useState(0);
    const [hasNextUsersPage, setHasNextUsersPage] = useState(false);

    // Transaction Pagination State
    const [txPageTokens, setTxPageTokens] = useState([null]);
    const [currentTxPage, setCurrentTxPage] = useState(0);
    const [hasNextTxPage, setHasNextTxPage] = useState(false);

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async (pageIndex = 0) => {
        try {
            setLoading(true);
            const token = usersPageTokens[pageIndex];
            const data = await getAllUsers(10, token);
            setUsers(data.users || []);
            setHasNextUsersPage(!!data.nextPageToken);

            // If we have a next token and we are at the end of our known tokens, add it
            if (data.nextPageToken) {
                setUsersPageTokens(prev => {
                    const newTokens = [...prev];
                    if (newTokens.length <= pageIndex + 1) {
                        newTokens[pageIndex + 1] = data.nextPageToken;
                    }
                    return newTokens;
                });
            }
        } catch (err) {
            setError('Failed to load users: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleUsersPageChange = (direction) => {
        if (direction === 'next' && hasNextUsersPage) {
            const newPage = currentUsersPage + 1;
            setCurrentUsersPage(newPage);
            loadUsers(newPage);
        } else if (direction === 'prev' && currentUsersPage > 0) {
            const newPage = currentUsersPage - 1;
            setCurrentUsersPage(newPage);
            loadUsers(newPage);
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
            const result = await addCreditsToUserByEmail(
                userEmail.trim(),
                parseInt(creditsToAdd),
                reason || 'Admin credit addition'
            );

            setSuccess(`Added ${creditsToAdd} credits to ${userEmail}`);
            setUserEmail('');
            setCreditsToAdd('');
            setReason('');
            dispatchCreditsUpdated();
            dispatchCreditsUpdated();
            loadUsers(currentUsersPage);

            if (selectedUser && selectedUser.email === userEmail.trim()) {
                viewTransactions(selectedUser, currentTxPage);
            }
        } catch (err) {
            setError('Failed: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const viewTransactions = async (targetUser, pageIndex = 0) => {
        if (targetUser !== selectedUser) {
            setTxPageTokens([null]);
            setCurrentTxPage(0);
            pageIndex = 0;
        }

        setSelectedUser(targetUser);
        setLoadingTransactions(true);
        try {
            let token = null;
            if (pageIndex > 0) {
                token = txPageTokens[pageIndex];
            }

            const data = await getUserTransactions(targetUser.id, 10, token);
            const txs = data.transactions || [];
            const normalizedTxs = txs.map(tx => ({
                ...tx,
                amount: tx.amount !== undefined ? tx.amount : tx.credits
            }));
            setTransactions(normalizedTxs);
            setHasNextTxPage(!!data.nextPageToken);

            if (data.nextPageToken) {
                setTxPageTokens(prev => {
                    const newTokens = targetUser !== selectedUser ? [null] : [...prev];
                    if (newTokens.length <= pageIndex + 1) {
                        newTokens[pageIndex + 1] = data.nextPageToken;
                    }
                    return newTokens;
                });
            }
        } catch (err) {
            setError("Failed to load transactions: " + err.message);
        } finally {
            setLoadingTransactions(false);
        }
    };

    const handleTxPageChange = (direction) => {
        if (direction === 'next' && hasNextTxPage) {
            const newPage = currentTxPage + 1;
            setCurrentTxPage(newPage);
            viewTransactions(selectedUser, newPage);
        } else if (direction === 'prev' && currentTxPage > 0) {
            const newPage = currentTxPage - 1;
            setCurrentTxPage(newPage);
            viewTransactions(selectedUser, newPage);
        }
    };

    const handleRevert = async (txId) => {
        if (!confirm("Revert this transaction?")) return;
        try {
            setLoadingTransactions(true);
            await revertTransaction(txId);
            setSuccess("Transaction reverted.");
            setSuccess("Transaction reverted.");
            loadUsers(currentUsersPage);
            if (selectedUser) viewTransactions(selectedUser, currentTxPage);
        } catch (err) {
            setError("Failed to revert: " + err.message);
        } finally {
            setLoadingTransactions(false);
        }
    };

    const filteredUsers = users.filter(user =>
        user.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (timestamp) => {
        if (!timestamp) return 'N/A';
        const date = timestamp.seconds ? new Date(timestamp.seconds * 1000) : new Date(timestamp);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    // Calculate Stats
    const totalUsers = users.length;
    const totalCredits = users.reduce((acc, curr) => acc + (curr.credits || 0), 0);

    return (
        <div className="flex h-screen bg-[#0f0f0f] text-white font-sans overflow-hidden">
            {/* Sidebar */}
            <aside className="w-64 border-r border-white/5 bg-[#111] flex flex-col">
                <div className="p-6 border-b border-white/5 flex items-center gap-3">
                    <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20">C</div>
                    <span className="font-bold text-lg tracking-tight">Canvas<span className="text-indigo-500">Pro</span></span>
                </div>

                <nav className="flex-1 p-4 space-y-1">
                    <SidebarItem
                        icon={<LayoutDashboard size={18} />}
                        label="Overview"
                        active={activeTab === 'overview'}
                        onClick={() => setActiveTab('overview')}
                    />
                    <SidebarItem
                        icon={<Users size={18} />}
                        label="Users"
                        active={activeTab === 'users'}
                        onClick={() => setActiveTab('users')}
                    />
                    <SidebarItem
                        icon={<Gift size={18} />}
                        label="Credits"
                        active={activeTab === 'credits'}
                        onClick={() => setActiveTab('credits')}
                    />
                </nav>

                <div className="p-4 border-t border-white/5">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-white/5 mb-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold">
                            {user?.email?.[0].toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{user?.email}</p>
                            <p className="text-xs text-neutral-500">Administrator</p>
                        </div>
                    </div>
                    <button
                        onClick={logout}
                        className="w-full flex items-center gap-2 text-neutral-400 hover:text-white p-2 text-sm transition-colors"
                    >
                        <LogOut size={16} /> Sign Out
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto bg-[#0f0f0f]">
                {/* Top Header */}
                <header className="h-16 border-b border-white/5 flex items-center justify-between px-8 bg-[#0f0f0f]/80 backdrop-blur sticky top-0 z-30">
                    <h1 className="text-xl font-semibold capitalize">{activeTab}</h1>
                    <div className="flex items-center gap-4">
                        <button className="p-2 text-neutral-400 hover:text-white transition-colors relative">
                            <Bell size={20} />
                            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full"></span>
                        </button>
                    </div>
                </header>

                <div className="p-8 max-w-7xl mx-auto space-y-8">
                    {/* Status Messages */}
                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center justify-between animate-in fade-in slide-in-from-top-2">
                            <span className="text-red-400 text-sm font-medium">{error}</span>
                            <button onClick={() => setError(null)}><X size={16} className="text-red-400" /></button>
                        </div>
                    )}
                    {success && (
                        <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl flex items-center justify-between animate-in fade-in slide-in-from-top-2">
                            <span className="text-green-400 text-sm font-medium">{success}</span>
                            <button onClick={() => setSuccess(null)}><X size={16} className="text-green-400" /></button>
                        </div>
                    )}

                    {/* OVERVIEW TAB */}
                    {activeTab === 'overview' && (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <StatCard icon={<Users className="text-blue-400" />} label="Total Users" value={totalUsers} />
                                <StatCard icon={<Wallet className="text-purple-400" />} label="Global Credits" value={totalCredits} />
                                <StatCard icon={<LayoutDashboard className="text-green-400" />} label="Active Sessions" value="-" />
                            </div>

                            <div className="bg-[#111] border border-white/5 rounded-2xl overflow-hidden">
                                <div className="p-6 border-b border-white/5 flex items-center justify-between">
                                    <h2 className="font-semibold">Recent Users</h2>
                                    <button onClick={() => setActiveTab('users')} className="text-sm text-indigo-400 hover:text-indigo-300">View All</button>
                                </div>
                                <Table
                                    users={users.slice(0, 5)}
                                    onSelectUser={(u) => {
                                        setUserEmail(u.email);
                                        setActiveTab('credits');
                                    }}
                                    onViewTx={viewTransactions}
                                />
                            </div>
                        </>
                    )}

                    {/* USERS TAB */}
                    {activeTab === 'users' && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-4 bg-[#111] p-2 rounded-xl border border-white/5">
                                <Search className="text-neutral-500 ml-2" size={20} />
                                <input
                                    type="text"
                                    placeholder="Search users by email..."
                                    className="bg-transparent border-none outline-none text-white flex-1 h-10"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <div className="bg-[#111] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
                                <Table
                                    users={filteredUsers}
                                    onSelectUser={(u) => {
                                        setUserEmail(u.email);
                                        setActiveTab('credits');
                                    }}
                                    onViewTx={viewTransactions}
                                />
                                {/* Pagination Controls */}
                                <div className="p-4 border-t border-white/5 flex items-center justify-between">
                                    <button
                                        onClick={() => handleUsersPageChange('prev')}
                                        disabled={currentUsersPage === 0 || loading}
                                        className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                        Previous
                                    </button>
                                    <span className="text-sm text-neutral-500">Page {currentUsersPage + 1}</span>
                                    <button
                                        onClick={() => handleUsersPageChange('next')}
                                        disabled={!hasNextUsersPage || loading}
                                        className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* CREDITS TAB */}
                    {activeTab === 'credits' && (
                        <div className="max-w-xl mx-auto">
                            <div className="bg-[#111] border border-white/5 rounded-2xl p-8 shadow-2xl">
                                <div className="flex items-center gap-4 mb-8">
                                    <div className="w-12 h-12 bg-indigo-500/10 rounded-full flex items-center justify-center">
                                        <Gift className="text-indigo-500" size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold">Distribute Credits</h2>
                                        <p className="text-neutral-400 text-sm">Add usage credits to user accounts</p>
                                    </div>
                                </div>

                                <form onSubmit={handleAddCredits} className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-sm text-neutral-400">User Email</label>
                                        <input
                                            type="email"
                                            required
                                            value={userEmail}
                                            onChange={(e) => setUserEmail(e.target.value)}
                                            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-white focus:border-indigo-500 outline-none transition-colors"
                                            placeholder="user@example.com"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm text-neutral-400">Amount</label>
                                        <input
                                            type="number"
                                            required
                                            min="1"
                                            value={creditsToAdd}
                                            onChange={(e) => setCreditsToAdd(e.target.value)}
                                            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-white focus:border-indigo-500 outline-none transition-colors"
                                            placeholder="100"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm text-neutral-400">Reason (Optional)</label>
                                        <input
                                            type="text"
                                            value={reason}
                                            onChange={(e) => setReason(e.target.value)}
                                            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-white focus:border-indigo-500 outline-none transition-colors"
                                            placeholder="Bonus / Refund"
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium transition-all shadow-lg shadow-indigo-500/20 disabled:opacity-50"
                                    >
                                        {loading ? 'Processing...' : 'Add Credits'}
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* Transaction Modal */}
            {selectedUser && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-[#111] border border-white/10 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[85vh]">
                        <div className="p-6 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                            <div>
                                <h3 className="text-lg font-bold">History</h3>
                                <p className="text-sm text-neutral-500">{selectedUser.email}</p>
                            </div>
                            <button onClick={() => setSelectedUser(null)} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                                <X size={20} className="text-neutral-400" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-0">
                            {loadingTransactions ? (
                                <div className="p-12 text-center text-neutral-500">Loading...</div>
                            ) : transactions.length === 0 ? (
                                <div className="p-12 text-center text-neutral-500">No transactions found</div>
                            ) : (
                                <div className="divide-y divide-white/5">
                                    {transactions.map(tx => (
                                        <div key={tx.id} className="p-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors group">
                                            <div className="flex items-center gap-4">
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${tx.type === 'usage' ? 'bg-blue-500/10 text-blue-400' :
                                                    tx.reverted ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'
                                                    }`}>
                                                    {tx.reverted ? <RotateCcw size={18} /> :
                                                        tx.type === 'usage' ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                                                </div>
                                                <div>
                                                    <p className="font-medium text-sm text-neutral-200">{tx.description || 'Transaction'}</p>
                                                    <p className="text-xs text-neutral-500">{formatDate(tx.createdAt)}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className={`font-mono font-bold ${tx.type === 'usage' ? 'text-neutral-200' : 'text-green-400'}`}>
                                                    {tx.type === 'usage' ? '-' : '+'}{Math.abs(tx.amount)}
                                                </p>
                                                {!tx.reverted && tx.type !== 'reversal' && (
                                                    <button
                                                        onClick={() => handleRevert(tx.id)}
                                                        className="text-xs text-red-400 opacity-0 group-hover:opacity-100 transition-opacity hover:underline mt-1"
                                                    >
                                                        Revert
                                                    </button>
                                                )}
                                                {tx.reverted && <span className="text-xs text-red-500">Reverted</span>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        {/* Transaction Pagination */}
                        <div className="p-4 border-t border-white/5 flex items-center justify-between bg-white/[0.02]">
                            <button
                                onClick={() => handleTxPageChange('prev')}
                                disabled={currentTxPage === 0 || loadingTransactions}
                                className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                                Previous
                            </button>
                            <span className="text-sm text-neutral-500">Page {currentTxPage + 1}</span>
                            <button
                                onClick={() => handleTxPageChange('next')}
                                disabled={!hasNextTxPage || loadingTransactions}
                                className="px-4 py-2 bg-white/5 rounded-lg text-sm text-neutral-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// Subcomponents
function SidebarItem({ icon, label, active, onClick }) {
    return (
        <button
            onClick={onClick}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${active
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
        >
            {icon}
            <span>{label}</span>
            {active && <ChevronRight size={14} className="ml-auto opacity-50" />}
        </button>
    );
}

function StatCard({ icon, label, value }) {
    return (
        <div className="bg-[#111] p-6 rounded-2xl border border-white/5 shadow-xl flex items-center gap-4">
            <div className="p-3 bg-white/5 rounded-xl">
                {icon}
            </div>
            <div>
                <p className="text-sm text-neutral-500">{label}</p>
                <p className="text-2xl font-bold">{value}</p>
            </div>
        </div>
    );
}

function Table({ users, onSelectUser, onViewTx }) {
    return (
        <table className="w-full text-left border-collapse">
            <thead>
                <tr className="border-b border-white/5 bg-white/[0.02] text-xs uppercase text-neutral-500 font-medium">
                    <th className="px-6 py-4">User</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Credits</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
                {users.map(u => (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors group">
                        <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-neutral-800 to-neutral-700 flex items-center justify-center text-xs font-bold text-neutral-300">
                                    {u.email[0].toUpperCase()}
                                </div>
                                <div>
                                    <div className="font-medium text-sm text-neutral-200">{u.email}</div>
                                    <div className="text-xs text-neutral-600">{u.id.slice(0, 8)}...</div>
                                </div>
                            </div>
                        </td>
                        <td className="px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/10 text-green-400">
                                Active
                            </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-sm text-neutral-300">
                            {u.credits}
                        </td>
                        <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2 opacity-50 group-hover:opacity-100 transition-opacity">
                                <button
                                    onClick={() => onSelectUser(u)}
                                    className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-white transition-colors"
                                    title="Add Credits"
                                >
                                    <Plus size={16} />
                                </button>
                                <button
                                    onClick={() => onViewTx(u)}
                                    className="p-2 hover:bg-white/10 rounded-lg text-neutral-400 hover:text-white transition-colors"
                                    title="View Transactions"
                                >
                                    <History size={16} />
                                </button>
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
