"use client";

import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { Move, Wand2, Layers, Check, ArrowRight, Expand } from "lucide-react";
import { useEffect } from 'react';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  // Redirect authenticated users to /app
  useEffect(() => {
    if (!loading && user) {
      router.push('/app');
    }
  }, [user, loading, router]);

  const handleGetStarted = () => {
    if (user) {
      router.push('/app');
    } else {
      router.push('/login');
    }
  };

  return (
    <div className="min-h-screen bg-black text-white overflow-x-hidden selection:bg-white/30">

      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-black/50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Expand className="h-6 w-6 text-white" />
            <span className="font-bold text-lg tracking-tight">Canvas Pro</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="text-sm text-neutral-400 hover:text-white transition-colors hidden sm:block">Features</a>
            <a href="#pricing" className="text-sm text-neutral-400 hover:text-white transition-colors hidden sm:block">Pricing</a>
            <button
              onClick={handleGetStarted}
              className="px-4 py-2 bg-white text-black text-sm font-semibold rounded-lg hover:bg-neutral-200 transition-colors"
            >
              {user ? "Go to App" : "Sign In"}
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-32 px-6">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-neutral-800/20 via-black to-black pointer-events-none"></div>
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-white/5 text-xs font-medium text-neutral-300 mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
            New: AI Image Generation
          </div>
          <h1 className="text-5xl sm:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-b from-white to-neutral-500 bg-clip-text text-transparent">
            Reimagine Documents <br /> with Canvas Pro
          </h1>
          <p className="text-lg sm:text-xl text-neutral-400 mb-10 max-w-2xl mx-auto leading-relaxed">
            The intelligent PDF editor that feels like an infinite canvas. Drag, drop, organize, and use generative AI to transform your documents.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={handleGetStarted}
              className="h-12 px-8 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold flex items-center gap-2 transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_30px_rgba(255,255,255,0.2)]"
            >
              Get Started Free <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={handleGetStarted}
              className="h-12 px-8 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white font-semibold transition-all backdrop-blur-sm"
            >
              View Demo
            </button>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-20 px-6 border-t border-white/5 bg-neutral-900/20">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-3 gap-6">
            <FeatureCard
              icon={<Move className="w-6 h-6 text-white" />}
              title="Intelligent Canvas"
              description="Break free from linear scrolling. Pan, zoom, and navigate your PDFs on an infinite 2D plane designed for productivity."
            />
            <FeatureCard
              icon={<Wand2 className="w-6 h-6 text-white" />}
              title="Generative AI Integration"
              description="Select any area of your document and use AI to regenerate, edit, or enhance images instantly ensuring high-res output."
            />
            <FeatureCard
              icon={<Layers className="w-6 h-6 text-white" />}
              title="Smart Organization"
              description="Drag and drop pages to reorder seamlessly. Visual thumbnail management makes restructuring complex documents effortless."
            />
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-24 px-6 relative">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">Simple, Transparent Pricing</h2>
            <p className="text-neutral-400">Choose the perfect plan for your creative needs.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <PricingCard
              tier="Starter"
              price="₹499"
              credits="100 Credits"
              features={['20 High-Res Generations', 'Priority Support']}
            />
            <PricingCard
              tier="Pro"
              price="₹1,999"
              credits="500 Credits"
              features={['100 High-Res Generations', 'Priority Support', 'Bulk Discount']}
              popular
            />
            <PricingCard
              tier="Business"
              price="₹3,499"
              credits="1000 Credits"
              features={['200 High-Res Generations', 'Priority Support', 'Best Value']}
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-white/5 text-center text-sm text-neutral-500">
        <div className="flex items-center justify-center gap-2 mb-4 opacity-50">
          <Expand className="h-4 w-4 text-white" />
          <span className="font-semibold text-white">Canvas Pro</span>
        </div>
        <p>&copy; {new Date().getFullYear()} Canvas Pro. All rights reserved.</p>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="p-8 rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-colors">
      <div className="h-12 w-12 rounded-xl bg-white/5 flex items-center justify-center mb-6">
        {icon}
      </div>
      <h3 className="text-xl font-bold mb-3">{title}</h3>
      <p className="text-neutral-400 leading-relaxed">{description}</p>
    </div>
  );
}

function PricingCard({ tier, price, credits, features, popular }) {
  return (
    <div className={`p-8 rounded-3xl border ${popular ? 'border-white bg-white/10' : 'border-white/10 bg-neutral-900/50'} relative flex flex-col`}>
      {popular && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white text-black text-[10px] font-bold px-3 py-1 rounded-full tracking-wide">
          MOST POPULAR
        </span>
      )}
      <div className="mb-2 text-sm font-medium text-neutral-400">{tier}</div>
      <div className="text-4xl font-bold mb-2">{price}</div>
      <div className="text-neutral-400 text-sm mb-6">{credits}</div>

      <div className="space-y-4 mb-8 flex-1">
        {features.map((feature, i) => (
          <div key={i} className="flex items-center gap-3 text-sm text-neutral-300">
            <div className="h-5 w-5 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
              <Check className="w-3 h-3 text-white" />
            </div>
            {feature}
          </div>
        ))}
      </div>

      <button className={`w-full py-3 rounded-xl font-semibold text-sm transition-all ${popular ? 'bg-white hover:bg-neutral-200 text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}>
        Get Started
      </button>
    </div>
  );
}
