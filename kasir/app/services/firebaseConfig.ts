import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: "key---",
    authDomain: "auth---",
    projectId: "projectId---",
    storageBucket: "kasirBuck---",
    messagingSenderId: "MsgId---",
    appId: "appId---",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);
