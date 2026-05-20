import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import type { Persistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

export const firebaseConfig = {
    apiKey: "AIzaSyA7egM7tX4hV88a3LoeCacWNvrYsMY4u8E",
    authDomain: "kasirjayamakmur-7f8f5.firebaseapp.com",
    projectId: "kasirjayamakmur-7f8f5",
    storageBucket: "kasirjayamakmur-7f8f5.firebasestorage.app",
    messagingSenderId: "812423122330",
    appId: "1:812423122330:web:a775976c8440bb2c073e23",
};



export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const getReactNativePersistence = (
    FirebaseAuth as typeof FirebaseAuth & {
        getReactNativePersistence: (
            storage: typeof ReactNativeAsyncStorage,
        ) => Persistence;
    }
).getReactNativePersistence;

export const initializeFirebaseAuth = (firebaseApp: FirebaseApp) => {
    try {
        return FirebaseAuth.initializeAuth(firebaseApp, {
            persistence: getReactNativePersistence(ReactNativeAsyncStorage),
        });
    } catch (error: any) {
        if (error?.code === "auth/already-initialized") {
            return FirebaseAuth.getAuth(firebaseApp);
        }

        throw error;
    }
};

export const auth = initializeFirebaseAuth(app);
export const db = getFirestore(app);
