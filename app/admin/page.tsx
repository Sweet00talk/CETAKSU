"use client";

import React, { useEffect, useState } from "react";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  doc,
  query,
  orderBy,
} from "firebase/firestore";
import { auth, db, CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "@/lib/firebase";

const ADMIN_CATEGORIES = [
  "Roundneck SS",
  "Roundneck LS",
  "Muslimah A",
  "Muslimah B",
  "Polo",
  "V Neck",
  "Kemeja",
];

type ProductItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl: string;
  description: string;
};

type BannerItem = {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  ctaText: string;
  imageUrl: string;
  expiresAt: string;
  active: boolean;
  createdAt: number;
};

function isBannerExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const endTime = new Date(expiresAt).getTime();
  if (Number.isNaN(endTime)) return false;
  return Date.now() > endTime;
}

function getBannerStatusLabel(item: BannerItem): string {
  const expired = isBannerExpired(item.expiresAt);
  if (!item.active && expired) return "DIMATIKAN MANUAL & TAMAT TEMPOH";
  if (!item.active) return "DIMATIKAN MANUAL (Tersembunyi)";
  if (expired) return "TAMAT TEMPOH (Auto Sembunyi)";
  return "AKTIF DI WEB";
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // State Banner Iklan
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [bannerTag, setBannerTag] = useState("CETAKSU STUDIO");
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const [bannerCta, setBannerCta] = useState("Lihat Katalog");
  const [bannerExpiresAt, setBannerExpiresAt] = useState("");
  const [noExpiry, setNoExpiry] = useState(true);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  // State Produk
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState(ADMIN_CATEGORIES[0]);
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoadingAuth(false);
      if (currentUser) {
        fetchProducts();
        fetchBanners();
      }
    });
    return () => unsub();
  }, []);

  const uploadToCloudinary = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      {
        method: "POST",
        body: formData,
      }
    );
    const data = await res.json();
    if (!data.secure_url) {
      throw new Error("Gagal memuat naik gambar ke Cloudinary.");
    }
    return data.secure_url as string;
  };

  const fetchBanners = async () => {
    const q = query(collection(db, "banners"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const list: BannerItem[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        tag: String(data.tag || "CETAKSU"),
        title: String(data.title || ""),
        subtitle: String(data.subtitle || ""),
        ctaText: String(data.ctaText || "Lihat Katalog"),
        imageUrl: String(data.imageUrl || ""),
        expiresAt: String(data.expiresAt || ""),
        active: data.active !== false,
        createdAt: Number(data.createdAt || 0),
      };
    });
    setBanners(list);
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBanner(true);
    setBannerMsg("");
    try {
      let imageUrl = "";
      if (bannerFile) {
        imageUrl = await uploadToCloudinary(bannerFile);
      }

      const finalExpiry = noExpiry ? "" : bannerExpiresAt;

      await addDoc(collection(db, "banners"), {
        tag: bannerTag.trim() || "CETAKSU",
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaText: bannerCta.trim() || "Lihat Katalog",
        imageUrl,
        expiresAt: finalExpiry,
        active: true,
        createdAt: Date.now(),
      });

      setBannerTitle("");
      setBannerSubtitle("");
      setBannerExpiresAt("");
      setNoExpiry(true);
      setBannerFile(null);
      setBannerMsg(
        finalExpiry
          ? "Banner ditambah (auto tamat ikut tarikh & boleh dimatikan manual bila-bila masa)."
          : "Banner ditambah (kekal selagi tidak dimatikan manual)."
      );
      await fetchBanners();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : "Ralat menyimpan banner.");
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBannerManual = async (item: BannerItem) => {
    const nextActive = !item.active;
    await updateDoc(doc(db, "banners", item.id), { active: nextActive });
    setBannerMsg(
      nextActive
        ? `"${item.title}" diaktifkan semula secara manual.`
        : `"${item.title}" dimatikan secara manual dan disembunyikan dari kedai.`
    );
    await fetchBanners();
  };

  const handleDeleteBanner = async (id: string) => {
    await deleteDoc(doc(db, "banners", id));
    await fetchBanners();
  };

  const fetchProducts = async () => {
    const q = query(collection(db, "products"), orderBy("name"));
    const snap = await getDocs(q);
    const list: ProductItem[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProductItem, "id">),
    }));
    setProducts(list);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setAuthError("Email atau kata laluan Admin tidak sah.");
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    try {
      let imageUrl = "";
      if (imageFile) {
        imageUrl = await uploadToCloudinary(imageFile);
      }

      await addDoc(collection(db, "products"), {
        name: name.trim(),
        category,
        price: Number(price),
        description: description.trim(),
        imageUrl,
      });

      setName("");
      setPrice("");
      setDescription("");
      setImageFile(null);
      setStatusMsg("Produk berjaya disimpan ke Firestore & Cloudinary.");
      await fetchProducts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Ralat menyimpan produk.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    await deleteDoc(doc(db, "products", id));
    await fetchProducts();
  };

  if (loadingAuth) {
    return <div className="admin-wrap">Memuatkan...</div>;
  }

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", background: "#fafafa", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
        <form onSubmit={handleLogin} className="admin-box" style={{ width: "100%", maxWidth: "380px" }}>
          <span className="cetaksu-section-label">CETAKSU</span>
          <h1 style={{ margin: "8px 0 18px", fontSize: "24px", fontWeight: 900 }}>Log Masuk Admin</h1>
          {authError && <p style={{ margin: "0 0 12px", fontSize: "12px", fontWeight: 700, color: "#b91c1c" }}>{authError}</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Admin"
              className="cetaksu-input"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata laluan"
              className="cetaksu-input"
            />
            <button type="submit" className="btn-pill-dark" style={{ width: "100%", padding: "12px 18px", marginTop: "4px" }}>
              Log Masuk
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#fafafa" }}>
      <div className="admin-wrap">
        <div className="admin-box" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
          <div>
            <span className="cetaksu-section-label">CETAKSU</span>
            <h1 style={{ margin: "4px 0 0", fontSize: "24px", fontWeight: 900 }}>Panel Pengurusan Kedai</h1>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <a href="/" className="btn-pill-outline" style={{ padding: "9px 16px" }}>
              Lihat Kedai
            </a>
            <button type="button" onClick={() => signOut(auth)} className="btn-pill-dark">
              Log Keluar
            </button>
          </div>
        </div>

        {/* Pengurusan Banner: Auto Tamat Tempoh + Kawalan Manual */}
        <form onSubmit={handleAddBanner} className="admin-box" style={{ marginTop: "20px" }}>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>Tambah Banner / Iklan</h2>

          <div className="admin-form-grid">
            <input
              type="text"
              value={bannerTag}
              onChange={(e) => setBannerTag(e.target.value)}
              placeholder="Label kecil (cth: PROMOSI BULAN INI)"
              className="cetaksu-input"
            />

            <input
              type="text"
              value={bannerCta}
              onChange={(e) => setBannerCta(e.target.value)}
              placeholder="Teks butang (cth: Lihat Katalog)"
              className="cetaksu-input"
            />

            <input
              type="text"
              required
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              placeholder="Tajuk iklan banner"
              className="cetaksu-input admin-span-2"
            />

            <textarea
              rows={2}
              value={bannerSubtitle}
              onChange={(e) => setBannerSubtitle(e.target.value)}
              placeholder="Penerangan ringkas iklan"
              className="cetaksu-textarea admin-span-2"
            />

            <div className="admin-span-2" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 700, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={noExpiry}
                  onChange={(e) => setNoExpiry(e.target.checked)}
                />
                Tiada tarikh tamat (kawal manual)
              </label>

              {!noExpiry && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 700 }}>Auto tamat pada:</span>
                  <input
                    type="datetime-local"
                    required={!noExpiry}
                    value={bannerExpiresAt}
                    onChange={(e) => setBannerExpiresAt(e.target.value)}
                    className="cetaksu-input"
                    style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                  />
                </div>
              )}
            </div>

            <input
              type="file"
              accept="image/*"
              onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
              className="cetaksu-input admin-span-2"
              style={{ padding: "8px 12px", fontSize: "12px" }}
            />

            {bannerMsg && (
              <p className="admin-span-2" style={{ margin: 0, fontSize: "13px", fontWeight: 700 }}>
                {bannerMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingBanner}
              className="btn-pill-dark admin-span-2"
              style={{ padding: "13px 20px" }}
            >
              {savingBanner ? "Menyimpan Banner..." : "Simpan Banner"}
            </button>
          </div>

          {banners.length > 0 && (
            <div style={{ marginTop: "24px", borderTop: "1px solid #e5e5e5", paddingTop: "18px" }}>
              <p style={{ margin: "0 0 12px", fontSize: "12px", fontWeight: 800, textTransform: "uppercase", color: "#666666" }}>
                Senarai Banner — Mod Auto & Manual ({banners.length})
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {banners.map((b) => {
                  const expired = isBannerExpired(b.expiresAt);
                  const liveOnStore = b.active && !expired;
                  return (
                    <div
                      key={b.id}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        border: "1px solid #e5e5e5",
                        borderRadius: "14px",
                        padding: "12px 16px",
                        background: liveOnStore ? "#ffffff" : "#f5f5f5",
                      }}
                    >
                      <div>
                        <p style={{ margin: 0, fontWeight: 800, fontSize: "14px" }}>
                          {b.title}{" "}
                          <span style={{ fontSize: "11px", fontWeight: 700, marginLeft: "6px" }}>
                            • {getBannerStatusLabel(b)}
                          </span>
                        </p>
                        <p style={{ margin: "3px 0 0", fontSize: "12px", color: "#666666" }}>
                          {b.expiresAt
                            ? `Auto tamat: ${new Date(b.expiresAt).toLocaleString("ms-MY")}`
                            : "Auto tamat: Tiada (ikut suis manual)"}
                        </p>
                      </div>

                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          onClick={() => handleToggleBannerManual(b)}
                          className={b.active ? "btn-pill-dark" : "btn-pill-outline"}
                        >
                          {b.active ? "Matikan Manual" : "Aktifkan Manual"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBanner(b.id)}
                          className="btn-pill-outline"
                        >
                          Padam
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        {/* Tambah Produk Baru */}
        <form onSubmit={handleAddProduct} className="admin-box" style={{ marginTop: "20px" }}>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>Tambah Produk Baru</h2>

          <div className="admin-form-grid">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama produk (cth: Jersey Gerik Night Walk)"
              className="cetaksu-input"
            />

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="cetaksu-select"
            >
              {ADMIN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <input
              type="number"
              step="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Harga (RM)"
              className="cetaksu-input"
            />

            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              className="cetaksu-input"
              style={{ padding: "8px 12px", fontSize: "12px" }}
            />

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Penerangan produk, jenis kain, atau info saiz"
              className="cetaksu-textarea admin-span-2"
            />

            {statusMsg && (
              <p className="admin-span-2" style={{ margin: 0, fontSize: "13px", fontWeight: 700 }}>
                {statusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-pill-dark admin-span-2"
              style={{ padding: "13px 20px" }}
            >
              {saving ? "Sedang Muat Naik & Simpan..." : "Simpan Produk"}
            </button>
          </div>
        </form>

        <div className="cetaksu-section">
          <div className="cetaksu-section-head">
            <h2 className="cetaksu-section-title">Produk Aktif ({products.length})</h2>
          </div>

          <div className="cetaksu-grid">
            {products.map((p) => (
              <div key={p.id} className="cetaksu-card" style={{ cursor: "default" }}>
                <div className="cetaksu-thumb">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.name} />
                  ) : (
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "#888888" }}>
                      Tiada Gambar
                    </span>
                  )}
                  <span className="cetaksu-badge">{p.category}</span>
                </div>

                <div className="cetaksu-card-body">
                  <p className="cetaksu-card-title">{p.name}</p>
                  <div className="cetaksu-card-foot">
                    <span className="cetaksu-price">RM {Number(p.price).toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p.id)}
                      className="btn-pill-outline"
                    >
                      Padam
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}