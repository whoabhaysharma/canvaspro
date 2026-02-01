"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isAdmin, addCreditsToUserByEmail, getAllUsers } from '@/lib/payment';
import { dispatchCreditsUpdated } from './CreditsDisplay';
import { X, Plus, Users, CreditCard, Search, UserPlus, Gift } from 'lucide-react';

export default function AdminPanel({ isOpen, onClose }) {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('add-credits');
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // Add credits form
    const [userEmail, setUserEmail] = useState('');
    const [creditsToAdd, setCreditsToAdd] = useState('');
    const [reason, setReason] = useState('');

    // User search
    const [searchTerm, setSearchTerm] = useState('');

    // Check if current user is admin
    const userIsAdmin = user && isAdmin(user.email);

    useEffect(() => {
        if (isOpen && userIsAdmin && activeTab === 'manage-users') {
            loadUsers();
        }
    }, [isOpen, userIsAdmin, activeTab]);

    const loadUsers = async () => {
        try {
            setLoading(true);
            setError(null);
            console.log('Loading users...', { userIsAdmin, userEmail: user?.email });
            const allUsers = await getAllUsers();
            console.log('Users loaded:', allUsers);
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

            // Dispatch event to refresh credits display across all components
            dispatchCreditsUpdated();

            // Refresh users list if we're on that tab
            if (activeTab === 'manage-users') {
                loadUsers();
            }
        } catch (err) {
            setError('Failed to add credits: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const filteredUsers = users.filter(user =>
        user.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (timestamp) => {
        if (!timestamp) return 'N/A';
        return new Date(timestamp.seconds * 1000).toLocaleDateString();
    };

    if (!isOpen) return null;

    // If not admin, show access denied
    if (!userIsAdmin) {
        return (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
                <div className="bg-neutral-900 border border-red-500/20 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between p-6 border-b border-red-500/20">
                        <h2 className="text-xl font-bold text-red-400">Access Denied</h2>
                        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-lg">
                            <X className="w-6 h-6 text-neutral-400" />
                        </button>
                    </div>
                    <div className="p-6">
                        <p className="text-neutral-300 mb-4">
                            You don't have permission to access the admin panel.
                        </p>
                        <button
                            onClick={onClose}
                            className="w-full py-2.5 bg-red-600 hover:bg-red-500 rounded-xl text-white font-medium"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
            <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-white/10">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-500 rounded-lg">
                            <CreditCard className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-white">Admin Panel</h2>
                            <p className="text-neutral-400">Manage users and credits</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-lg">
                        <X className="w-6 h-6 text-neutral-400" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-white/10">
                    <button
                        onClick={() => setActiveTab('add-credits')}
                        className={`px-6 py-3 font-medium transition-colors ${activeTab === 'add-credits'
                            ? 'text-indigo-400 border-b-2 border-indigo-400'
                            : 'text-neutral-400 hover:text-neutral-300'
                            }`}
                    >
                        <div className="flex items-center gap-2">
                            <Plus className="w-4 h-4" />
                            Add Credits
                        </div>
                    </button>
                    <button
                        onClick={() => setActiveTab('manage-users')}
                        className={`px-6 py-3 font-medium transition-colors ${activeTab === 'manage-users'
                            ? 'text-indigo-400 border-b-2 border-indigo-400'
                            : 'text-neutral-400 hover:text-neutral-300'
                            }`}
                    >
                        <div className="flex items-center gap-2">
                            <Users className="w-4 h-4" />
                            Manage Users
                        </div>
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto max-h-[60vh]">
                    {/* Success/Error Messages */}
                    {error && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg">
                            <p className="text-red-400 text-sm">{error}</p>
                        </div>
                    )}

                    {success && (
                        <div className="mb-6 p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                            <p className="text-green-400 text-sm">{success}</p>
                        </div>
                    )}

                    {/* Add Credits Tab */}
                    {activeTab === 'add-credits' && (
                        <div>
                            <div className="mb-6">
                                <h3 className="text-lg font-semibold text-white mb-2">Add Credits to User</h3>
                                <p className="text-neutral-400 text-sm">
                                    Add credits to any user account by entering their email address.
                                </p>
                            </div>

                            <form onSubmit={handleAddCredits} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                                        User Email *
                                    </label>
                                    <input
                                        type="email"
                                        value={userEmail}
                                        onChange={(e) => setUserEmail(e.target.value)}
                                        placeholder="user@example.com"
                                        className="w-full p-3 bg-black border border-white/10 rounded-lg text-white placeholder:text-neutral-500 focus:border-indigo-500 outline-none"
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                                        Credits to Add *
                                    </label>
                                    <input
                                        type="number"
                                        value={creditsToAdd}
                                        onChange={(e) => setCreditsToAdd(e.target.value)}
                                        placeholder="50"
                                        min="1"
                                        className="w-full p-3 bg-black border border-white/10 rounded-lg text-white placeholder:text-neutral-500 focus:border-indigo-500 outline-none"
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                                        Reason (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        placeholder="e.g., Promotional credits, Support compensation"
                                        className="w-full p-3 bg-black border border-white/10 rounded-lg text-white placeholder:text-neutral-500 focus:border-indigo-500 outline-none"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || !userEmail || !creditsToAdd}
                                    className="w-full py-3 px-6 bg-indigo-600 hover:bg-indigo-500 disabled:bg-neutral-600 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors flex items-center justify-center gap-2"
                                >
                                    {loading ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                                            Adding Credits...
                                        </>
                                    ) : (
                                        <>
                                            <Gift className="w-5 h-5" />
                                            Add Credits
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>
                    )}

                    {/* Manage Users Tab */}
                    {activeTab === 'manage-users' && (
                        <div>
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="text-lg font-semibold text-white">All Users</h3>
                                    <p className="text-neutral-400 text-sm">
                                        View and manage user accounts and credit balances.
                                    </p>
                                </div>
                                <button
                                    onClick={loadUsers}
                                    disabled={loading}
                                    className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-sm font-medium text-white transition-colors"
                                >
                                    Refresh
                                </button>
                            </div>

                            {/* Search */}
                            <div className="mb-4">
                                <div className="relative">
                                    <Search className="absolute left-3 top-3 w-4 h-4 text-neutral-400" />
                                    <input
                                        type="text"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder="Search users by email..."
                                        className="w-full pl-10 pr-4 py-2.5 bg-black border border-white/10 rounded-lg text-white placeholder:text-neutral-500 focus:border-indigo-500 outline-none"
                                    />
                                </div>
                            </div>

                            {/* Users List */}
                            {loading ? (
                                <div className="text-center py-8">
                                    <div className="w-8 h-8 border-2 border-white/20 border-t-indigo-500 rounded-full animate-spin mx-auto mb-4"></div>
                                    <p className="text-neutral-400">Loading users...</p>
                                </div>
                            ) : filteredUsers.length > 0 ? (
                                <div className="space-y-3">
                                    {filteredUsers.map((user) => (
                                        <div key={user.id} className="p-4 bg-white/5 border border-white/10 rounded-lg">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="font-medium text-white">{user.email}</p>
                                                    <p className="text-sm text-neutral-400">
                                                        Created: {formatDate(user.createdAt)}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-lg font-bold text-indigo-400">
                                                        {user.credits || 0} credits
                                                    </p>
                                                    <button
                                                        onClick={() => {
                                                            setUserEmail(user.email);
                                                            setActiveTab('add-credits');
                                                        }}
                                                        className="text-sm text-neutral-400 hover:text-white transition-colors"
                                                    >
                                                        Add credits →
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-8">
                                    <UserPlus className="w-12 h-12 text-neutral-600 mx-auto mb-4" />
                                    <p className="text-neutral-400">
                                        {searchTerm ? 'No users found matching your search.' : 'No users found.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}