import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, signInAnonymously } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getAnalytics, logEvent, isSupported } from "firebase/analytics";

const firebaseConfig = {
  projectId: "project-cadb939b-5240-4a1d-8ec",
  appId: "1:508732203695:web:c1316c5d6fddf2bf10ea5a",
  apiKey: "AIzaSyB5G2YEzu--_MCAH25n3lExB89sukmcjuw",
  authDomain: "project-cadb939b-5240-4a1d-8ec.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-70f11d9a-0218-4454-b0d3-4e5739e6d33e",
  storageBucket: "project-cadb939b-5240-4a1d-8ec.firebasestorage.app",
  messagingSenderId: "508732203695"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Analytics dynamically to prevent breakage in restrictive iframes
let analytics: any = null;
isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
      console.log("Firebase Analytics initialized successfully.");
    } else {
      console.log("Firebase Analytics is not supported in this runtime environment.");
    }
  })
  .catch((err) => {
    console.warn("Analytics initialization skipped:", err);
  });

/**
 * Safely logs custom analytics events. Fallbacks to console logging in unsupported environments.
 */
export const logAnalyticsEvent = (eventName: string, params?: Record<string, any>) => {
  if (analytics) {
    try {
      logEvent(analytics, eventName, params);
      console.log(`[Analytics] Logged: ${eventName}`, params);
    } catch (err) {
      console.warn(`[Analytics Error] Failed to log ${eventName}:`, err);
    }
  } else {
    console.log(`[Analytics Simulated] ${eventName}`, params);
  }
};

// Configure GoogleAuthProvider custom parameters if needed
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export const signInWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Google Sign-In Error:", error);
    throw error;
  }
};

export const signInAsGuest = async () => {
  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (error) {
    console.warn("Guest Sign-In is disabled or restricted in Firebase console:", error);
    throw error;
  }
};

export const logout = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Sign-Out Error:", error);
    throw error;
  }
};
