import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from "firebase/auth";
import { getAnalytics, isSupported } from "firebase/analytics";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
let app;
let auth;
let googleProvider;
let analytics;
let functions;

if (typeof window !== "undefined" || process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
    try {
        app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
        auth = getAuth(app);
        googleProvider = new GoogleAuthProvider();

        // Initialize Functions
        functions = getFunctions(app);

        // Connect to emulators in development
        if (process.env.NODE_ENV === 'development') {
            connectFunctionsEmulator(functions, "localhost", 5001);
            connectAuthEmulator(auth, "http://localhost:9099");
        }

        // Initialize Analytics only on client side
        if (typeof window !== "undefined") {
            isSupported().then((yes) => {
                if (yes) {
                    analytics = getAnalytics(app);
                }
            });
        }
    } catch (error) {
        console.error("Firebase initialization error:", error);
    }
}

export { auth, googleProvider, analytics, functions };
