"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import dynamic from "next/dynamic";
import AdminDashboard from "@/components/AdminDashboard";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), {
    ssr: false,
    loading: () => (
        <div className="flex items-center justify-center p-8 bg-black h-screen">
            <div className="animate-spin h-6 w-6 border-2 border-white border-t-transparent rounded-full mr-2"></div>
            <span className="text-neutral-400">Loading Canvas Pro...</span>
        </div>
    ),
});

export default function AppPage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login");
        }
    }, [user, loading, router]);

    if (loading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-black text-white">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-t-transparent border-white"></div>
            </div>
        );
    }

    if (!user) {
        return null; // Will redirect
    }

    if (user.role === 'admin') {
        return <AdminDashboard />;
    }

    return <PdfViewer />;
}
