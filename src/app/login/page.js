"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, googleProvider } from "@/lib/firebase";
import { signInWithPopup } from "firebase/auth";
import { Expand, ArrowRight } from "lucide-react";

export default function LoginPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);

    const handleSignIn = async () => {
        setLoading(true);
        try {
            if (!auth) {
                throw new Error("Firebase auth not initialized");
            }
            await signInWithPopup(auth, googleProvider);
            router.push("/app");
        } catch (error) {
            console.error("Error signing in", error);
            alert("Failed to sign in. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 relative overflow-hidden">
            {/* Background Ambience */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-neutral-800/20 blur-[100px] rounded-full"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-white/5 blur-[100px] rounded-full"></div>
            </div>

            <div className="w-full max-w-md relative z-10">
                <div className="mb-10 text-center">
                    <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-white/5 border border-white/10 mb-6 shadow-2xl shadow-white/5">
                        <Expand className="h-8 w-8 text-white" />
                    </div>
                    <h1 className="text-3xl font-bold tracking-tight mb-2">Welcome Back</h1>
                    <p className="text-neutral-400">Sign in to continue to your infinite canvas.</p>
                </div>

                <div className="bg-[#111111] border border-white/5 rounded-2xl p-8 shadow-xl">
                    <button
                        onClick={handleSignIn}
                        disabled={loading}
                        className="w-full h-14 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl flex items-center justify-center gap-3 transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
                    >
                        {loading ? (
                            <div className="h-5 w-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        ) : (
                            <>
                                <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5 opacity-80" />
                                Sign in with Google
                                <ArrowRight className="w-4 h-4 opacity-0 group-hover:opacity-100 -ml-2 group-hover:ml-0 transition-all" />
                            </>
                        )}
                    </button>

                    <div className="mt-8 text-center">
                        <p className="text-xs text-neutral-500">
                            By continuing, you agree to our <a href="#" className="underline hover:text-neutral-300">Terms of Service</a> and <a href="#" className="underline hover:text-neutral-300">Privacy Policy</a>.
                        </p>
                    </div>
                </div>

                <div className="mt-8 text-center">
                    <button onClick={() => router.push('/')} className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors">
                        ← Back to Home
                    </button>
                </div>
            </div>
        </div>
    );
}
