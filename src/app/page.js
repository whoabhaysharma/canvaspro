"use client";

import { useAuth } from "@/hooks/useAuth";
import { auth, googleProvider } from "@/lib/firebase";
import { signInWithPopup, signOut } from "firebase/auth";
import Image from "next/image";
import dynamic from "next/dynamic";

import AdminDashboard from "@/components/AdminDashboard";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin h-6 w-6 border-2 border-white border-t-transparent rounded-full mr-2"></div>
      Loading PDF Tools...
    </div>
  ),
});

export default function Home() {
  const { user, loading } = useAuth();

  const handleSignIn = async () => {
    if (!auth) {
      alert("Firebase configuration is missing! Please check your environment variables.");
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Error signing in", error);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out", error);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-black text-white">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-t-transparent border-white"></div>
      </div>
    );
  }

  // If user is logged in, check role
  if (user) {
    // Admins see the dashboard
    if (user.role === 'admin') {
      return <AdminDashboard />;
    }
    // Regular users see the PDF tool
    return <PdfViewer />;
  }

  // Otherwise show login page
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0a] bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.3),rgba(255,255,255,0))] p-4 text-white font-sans selection:bg-purple-500/30">
      <div className="relative group w-full max-w-5xl rounded-3xl border border-white/10 bg-neutral-900/50 p-8 shadow-2xl backdrop-blur-xl transition-all sm:p-12">
        {/* Decorative elements */}
        <div className="absolute -left-16 -top-16 h-32 w-32 rounded-full bg-purple-500/20 blur-3xl transition-all group-hover:bg-purple-500/30"></div>
        <div className="absolute -bottom-16 -right-16 h-32 w-32 rounded-full bg-blue-500/20 blur-3xl transition-all group-hover:bg-blue-500/30"></div>

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="space-y-8 max-w-md mx-auto">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tighter bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent sm:text-4xl">
                Vakeel
              </h1>
              <p className="text-neutral-400">
                Your premium AI legal assistant.
              </p>
              {!auth && (
                <p className="text-red-400 text-xs mt-2 bg-red-900/20 py-1 px-2 rounded">
                  Configuration Missing: Please Check Console
                </p>
              )}
            </div>

            <button
              onClick={handleSignIn}
              className="group relative w-full overflow-hidden rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-black shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all hover:bg-neutral-200 hover:shadow-[0_0_25px_rgba(255,255,255,0.2)] focus:outline-none focus:ring-2 focus:ring-white/50 focus:ring-offset-2 focus:ring-offset-black"
            >
              <div className="relative z-10 flex items-center justify-center gap-3">
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.24.81-.6z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </div>
            </button>

            <p className="text-xs text-neutral-500">
              By clicking continue, you agree to our{" "}
              <a href="#" className="underline hover:text-neutral-400">Terms of Service</a>{" "}
              and{" "}
              <a href="#" className="underline hover:text-neutral-400">Privacy Policy</a>.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
