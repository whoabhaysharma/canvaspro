import React from 'react';
import { X, Mail, Check } from 'lucide-react';

export default function PricingModal({ isOpen, onClose }) {
    if (!isOpen) return null;

    const pricingTiers = [
        { credits: 100, price: '₹499', features: ['20 High-Res Generations', 'Priority Support'] },
        { credits: 500, price: '₹1,999', features: ['100 High-Res Generations', 'Priority Support', ' Bulk Discount'] },
        { credits: 1000, price: '₹3,499', features: ['200 High-Res Generations', 'Priority Support', 'Best Value'] },
    ];

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>

                {/* Header */}
                <div className="p-6 border-b border-white/10 flex items-center justify-between bg-white/5">
                    <div>
                        <h2 className="text-xl font-bold text-white">Purchase Credits</h2>
                        <p className="text-neutral-400 text-sm mt-1">Contact admin to add credits to your account</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-lg transition-colors text-neutral-400 hover:text-white">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-8">
                    {/* Contact Section */}
                    <div className="bg-white/5 border border-white/10 rounded-xl p-6 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                        <div className="flex-1">
                            <h3 className="font-semibold text-white mb-1">How to Purchase</h3>
                            <p className="text-sm text-neutral-400 leading-relaxed">
                                Currently, payments are processed manually. Please contact support to buy credits.
                            </p>
                        </div>
                        <a
                            href="mailto:whoabhaysharma@gmail.com?subject=Purchase%20Credits%20Request"
                            className="flex items-center gap-2 bg-white hover:bg-neutral-200 text-black px-5 py-3 rounded-xl font-bold transition-all shadow-lg shadow-white/5 whitespace-nowrap w-full sm:w-auto justify-center"
                        >
                            <Mail size={18} />
                            Contact Admin
                        </a>
                    </div>

                    {/* Pricing Grid */}
                    <h3 className="text-sm font-semibold text-neutral-500 uppercase tracking-wider mb-4">Available Packages</h3>
                    <div className="grid md:grid-cols-3 gap-4">
                        {pricingTiers.map((tier, index) => (
                            <div key={index} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:border-white/30 transition-colors relative group">
                                {index === 1 && (
                                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white text-black text-[10px] font-bold px-2 py-0.5 rounded-full">POPULAR</span>
                                )}
                                <div className="text-center mb-4">
                                    <div className="text-3xl font-bold text-white mb-1">{tier.credits}</div>
                                    <div className="text-sm text-neutral-400 font-medium">Credits</div>
                                </div>
                                <div className="text-center text-2xl font-bold text-white mb-6">{tier.price}</div>
                                <ul className="space-y-2 mb-6">
                                    {tier.features.map((feature, i) => (
                                        <li key={i} className="flex items-start gap-2 text-xs text-neutral-300">
                                            <Check size={14} className="text-white mt-0.5" />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>

                    <div className="mt-8 text-center">
                        <p className="text-neutral-500 text-xs">
                            Email: <span className="text-neutral-300 select-all">whoabhaysharma@gmail.com</span>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
