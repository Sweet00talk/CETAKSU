import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBLv_jToPaGpIKa032TM1k4FB4yAkV8KNY",
  authDomain: "cetaksu-store.firebaseapp.com",
  projectId: "cetaksu-store",
  storageBucket: "cetaksu-store.firebasestorage.app",
  messagingSenderId: "144309106603",
  appId: "1:144309106603:web:a2f3d7baacb00dc4b7c4ee",
  measurementId: "G-XZC4WZQ1DC",
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const db = getFirestore(app);
export const auth = getAuth(app);

export const CLOUDINARY_CLOUD_NAME = "gilqwk3v";
export const CLOUDINARY_UPLOAD_PRESET = "inltrqsd";