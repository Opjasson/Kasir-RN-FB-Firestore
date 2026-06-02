import { deleteApp, initializeApp } from "firebase/app";
import {
    createUserWithEmailAndPassword,
    deleteUser,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signOut,
} from "firebase/auth";
import {
    Timestamp,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    orderBy,
    query,
    runTransaction,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import {
    auth,
    db,
    firebaseConfig,
    initializeFirebaseAuth,
} from "./firebaseConfig";

const LEGACY_API_HOST = "ip-address-legacy:5000";

type JsonValue = Record<string, any> | any[] | string | number | boolean | null;

class FirestoreResponse {
    ok: boolean;
    status: number;

    constructor(
        private readonly data: JsonValue,
        status = 200,
    ) {
        this.status = status;
        this.ok = status >= 200 && status < 300;
    }

    async json() {
        return this.data;
    }
}

class FirebaseApiResponse {
    ok: boolean;
    status: number;

    constructor(
        private payload: any,
        status = 200,
    ) {
        this.status = status;
        this.ok = status >= 200 && status < 300;
    }

    async json() {
        return this.payload;
    }
}

const originalFetch = globalThis.fetch.bind(globalThis);

const cleanData = (data: Record<string, any>) =>
    Object.fromEntries(
        Object.entries(data).filter(([, value]) => value !== undefined),
    );

const toIso = (value: any) => {
    if (value instanceof Timestamp) return value.toDate().toISOString();
    if (value?.toDate) return value.toDate().toISOString();
    if (value instanceof Date) return value.toISOString();
    return value;
};

const jsonResponse = (payload: any, status = 200) =>
    new FirebaseApiResponse(payload, status);

const withIsoDates = (data: Record<string, any>): Record<string, any> => ({
    ...data,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
    tanggal: toIso(data.tanggal),
});

const makeUuid = () =>
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
        const random = Math.floor(Math.random() * 16);
        const value = char === "x" ? random : (random & 0x3) | 0x8;
        return value.toString(16);
    });

const nextId = async (name: string) =>
    runTransaction(db, async (transaction) => {
        const counterRef = doc(db, "counters", name);
        const snapshot = await transaction.get(counterRef);
        const value = (snapshot.data()?.value ?? 0) + 1;
        transaction.set(counterRef, { value }, { merge: true });
        return value;
    });

const listCollection = async (name: string) => {
    const snapshots = await getDocs(query(collection(db, name), orderBy("id")));
    return snapshots.docs.map((snapshot) =>
        withIsoDates({ ...snapshot.data(), id: snapshot.data().id }),
    );
};

const getByNumericId = async (name: string, id: string) => {
    const snapshot = await getDoc(doc(db, name, id));
    if (!snapshot.exists()) return null;
    return withIsoDates({ ...snapshot.data(), id: snapshot.data().id });
};

const getBody = (init?: RequestInit) => {
    if (!init?.body || typeof init.body !== "string") return {};
    return JSON.parse(init.body);
};

const createByCounter = async (
    collectionName: string,
    data: Record<string, any>,
) => {
    const id = await nextId(collectionName);
    const now = Timestamp.now();
    const payload = cleanData({
        ...data,
        id,
        createdAt: now,
        updatedAt: now,
    });
    await setDoc(doc(db, collectionName, String(id)), payload);
    return withIsoDates(payload);
};

const findUserByField = async (field: "email" | "uid", value: string) => {
    const snapshots = await getDocs(
        query(collection(db, "users"), where(field, "==", value)),
    );
    return snapshots.empty ? null : withIsoDates(snapshots.docs[0].data());
};

const firebaseAuthMessage = (error: any) => {
    switch (error?.code) {
        case "auth/email-already-in-use":
            return "Email sudah terpakai!";
        case "auth/invalid-email":
            return "Format email tidak valid";
        case "auth/weak-password":
            return "Password minimal 6 karakter";
        case "auth/user-not-found":
        case "auth/invalid-credential":
        case "auth/wrong-password":
            return "Email atau password salah";
        default:
            return error?.message ?? "Terjadi kesalahan autentikasi";
    }
};

const createAuthUser = async (email: string, password: string) => {
    if (!auth.currentUser) {
        const credential = await createUserWithEmailAndPassword(
            auth,
            email,
            password,
        );
        return credential.user;
    }

    const secondaryApp = initializeApp(
        firebaseConfig,
        `register-${Date.now()}-${Math.random()}`,
    );
    const secondaryAuth = initializeFirebaseAuth(secondaryApp);

    try {
        const credential = await createUserWithEmailAndPassword(
            secondaryAuth,
            email,
            password,
        );
        return credential.user;
    } finally {
        await signOut(secondaryAuth).catch(() => undefined);
        await deleteApp(secondaryApp).catch(() => undefined);
    }
};

const getCarts = async (transaksiId?: number) => {
    const baseRef = collection(db, "cart");
    const snapshots = await getDocs(
        transaksiId
            ? query(baseRef, where("transaksiId", "==", transaksiId))
            : query(baseRef, orderBy("id")),
    );
    return snapshots.docs
        .map((snapshot) =>
            withIsoDates({ ...snapshot.data(), id: snapshot.data().id }),
        )
        .sort((a, b) => Number(a.id ?? 0) - Number(b.id ?? 0));
};

const getTransaksiWithCarts = async (transaksi: Record<string, any>) => ({
    ...withIsoDates(transaksi),
    carts: await getCarts(transaksi.id),
});

const findTransaksi = async (idOrUuid: string) => {
    const byId = await getByNumericId("transaksi", idOrUuid);
    if (byId) return byId;

    const snapshots = await getDocs(
        query(collection(db, "transaksi"), where("uuid", "==", idOrUuid)),
    );
    if (snapshots.empty) return null;
    return withIsoDates(snapshots.docs[0].data());
};

const handleBarang = async (
    parts: string[],
    method: string,
    init?: RequestInit,
) => {
    const id = parts[1];

    if (method === "GET" && !id)
        return new FirestoreResponse(await listCollection("barang"));
    if (method === "GET" && id)
        return new FirestoreResponse(await getByNumericId("barang", id));

    if (method === "POST") {
        await createByCounter("barang", getBody(init));
        return new FirestoreResponse({ msg: "Barang berhasil ditambahkan1" });
    }

    if (method === "PATCH" && id) {
        await updateDoc(
            doc(db, "barang", id),
            cleanData({ ...getBody(init), updatedAt: Timestamp.now() }),
        );
        return new FirestoreResponse({ msg: "Data berhasil dirubah" });
    }

    if (method === "DELETE" && id) {
        await deleteDoc(doc(db, "barang", id));
        return new FirestoreResponse({ msg: "Data berhasil dihapus!" });
    }

    return new FirestoreResponse({ msg: "Route barang tidak tersedia" }, 404);
};

const handleUser = async (
    parts: string[],
    method: string,
    init?: RequestInit,
) => {
    const id = parts[1];
    const body = getBody(init);

    if (method === "GET" && !id) {
        const data = (await listCollection("users")).map(
            ({ password, ...user }) => user,
        );
        return new FirestoreResponse({ msg: "get data succesfully", data });
    }

    if (method === "GET" && id) {
        const user = await getByNumericId("users", id);
        if (!user) return new FirestoreResponse(null);
        const absens = await handleAbsen(["absen", id], "GET");
        return new FirestoreResponse({ ...user, absens: await absens.json() });
    }

    if (method === "POST") {
        if (body.password !== body.confPassword) {
            return new FirestoreResponse(
                { msg: "Password dan Confirm Password tidak cocok" },
                400,
            );
        }
        const exists = await findUserByField("email", body.email);
        if (exists)
            return new FirestoreResponse({ msg: "Email sudah terpakai!" }, 400);

        let authUser;
        try {
            authUser = await createAuthUser(body.email, body.password);
            await createByCounter("users", {
                email: body.email,
                username: body.username ?? null,
                role: body.role,
                uid: authUser.uid,
            });
            return new FirestoreResponse({ msg: "Register berhasil" }, 201);
        } catch (error) {
            if (authUser) await deleteUser(authUser).catch(() => undefined);
            return new FirestoreResponse(
                { msg: firebaseAuthMessage(error) },
                400,
            );
        }
    }

    if (method === "PATCH" && id) {
        if (body.password !== body.confPassword) {
            return new FirestoreResponse(
                { msg: "Password dan Confirm Password tidak cocok" },
                400,
            );
        }
        await updateDoc(
            doc(db, "users", id),
            cleanData({
                email: body.email,
                username: body.username,
                role: body.role,
                updatedAt: Timestamp.now(),
            }),
        );
        return new FirestoreResponse({ msg: "Akun berhasil dirubah" }, 201);
    }

    if (method === "DELETE" && id) {
        await deleteDoc(doc(db, "users", id));
        return new FirestoreResponse({ msg: "Akun berhasil dihapus!" });
    }

    return new FirestoreResponse({ msg: "Route user tidak tersedia" }, 404);
};

const handleAuth = async (path: string, init?: RequestInit) => {
    const body = getBody(init);
    const user = await findUserByField("email", body.email);

    if (path === "forgotPass") {
        // const userSnap = await findUserByEmail(body.email);
        try {
            await sendPasswordResetEmail(auth, String(body.email ?? ""));
            return jsonResponse(
                { message: "Email ganti password telah dikirim" },
                201,
            );
        } catch {
            return jsonResponse(
                { message: "Email yang anda masukan salah" },
                401,
            );
        }
    }

    try {
        const credential = await signInWithEmailAndPassword(
            auth,
            body.email,
            body.password,
        );
        const profile = await findUserByField("uid", credential.user.uid);
        const response = profile ?? user;

        if (!response) {
            return new FirestoreResponse(
                { message: "Data akun belum terdaftar di Firestore" },
                401,
            );
        }

        return new FirestoreResponse(
            { message: "Login succesfully", response },
            201,
        );
    } catch (error) {
        return new FirestoreResponse(
            { message: firebaseAuthMessage(error) },
            401,
        );
    }
};

const handleAbsen = async (
    parts: string[],
    method: string,
    init?: RequestInit,
) => {
    const id = parts[1];
    const body = getBody(init);

    if (method === "GET" && !id)
        return new FirestoreResponse(await listCollection("absen"), 201);

    if (method === "GET" && id) {
        const snapshots = await getDocs(
            query(collection(db, "absen"), where("userId", "==", Number(id))),
        );
        return new FirestoreResponse(
            snapshots.docs
                .map((snapshot) => withIsoDates(snapshot.data()))
                .sort((a, b) => Number(a.id ?? 0) - Number(b.id ?? 0)),
            201,
        );
    }

    if (method === "POST") {
        const data = await createByCounter("absen", {
            jam_masuk: body.jam_masuk,
            jam_keluar: body.jam_keluar,
            tanggal: body.tanggal
                ? Timestamp.fromDate(new Date(body.tanggal))
                : Timestamp.now(),
            tunai: body.tunai ?? null,
            userId: Number(body.userId),
        });
        return new FirestoreResponse(
            { msg: "Data berhasil ditambahkan", data },
            201,
        );
    }

    if (method === "PATCH" && id) {
        await updateDoc(
            doc(db, "absen", id),
            cleanData({
                jam_masuk: body.jam_masuk,
                jam_keluar: body.jam_keluar,
                tanggal: body.tanggal
                    ? Timestamp.fromDate(new Date(body.tanggal))
                    : undefined,
                tunai: body.tunai,
                userId: body.userId ? Number(body.userId) : undefined,
                updatedAt: Timestamp.now(),
            }),
        );
        return new FirestoreResponse({ msg: "data berhasil dirubah!" });
    }

    return new FirestoreResponse({ msg: "Route absen tidak tersedia" }, 404);
};

const handleTransaksi = async (
    parts: string[],
    method: string,
    init?: RequestInit,
) => {
    const idOrUuid = parts[1];
    const body = getBody(init);

    if (method === "GET" && !idOrUuid) {
        const transaksi = await listCollection("transaksi");
        const response = await Promise.all(
            transaksi.map(getTransaksiWithCarts),
        );
        return new FirestoreResponse({ response });
    }

    if (method === "GET" && idOrUuid) {
        const transaksi = await findTransaksi(idOrUuid);
        return new FirestoreResponse(
            transaksi ? await getTransaksiWithCarts(transaksi) : null,
        );
    }

    if (method === "POST") {
        const response = await createByCounter("transaksi", {
            uuid: makeUuid(),
            namaPelanggan: null,
            namaKasir: null,
            alamatPelanggan: null,
            totalHarga: 0,
            bayarPelanggan: 0,
            buktiBayarUrl: null,
            userId: body.userId ? Number(body.userId) : null,
            userEmail: body.userEmail ?? null,
        });
        return new FirestoreResponse({ response });
    }

    if (method === "PATCH" && idOrUuid) {
        await updateDoc(
            doc(db, "transaksi", idOrUuid),
            cleanData({
                totalHarga: body.totalHarga,
                bayarPelanggan: body.bayarPelanggan,
                namaPelanggan: body.namaPelanggan,
                namaKasir: body.namaKasir,
                alamatPelanggan: body.alamatPelanggan,
                buktiBayarUrl: body.buktiBayarUrl,
                userId: body.userId ? Number(body.userId) : undefined,
                userEmail: body.userEmail,
                updatedAt: Timestamp.now(),
            }),
        );
        return new FirestoreResponse({ msg: "Data berhasil dirubah!" });
    }

    if (method === "DELETE" && idOrUuid) {
        const carts = await getCarts(Number(idOrUuid));
        await Promise.all(
            carts.map((cart) => deleteDoc(doc(db, "cart", String(cart.id)))),
        );
        await deleteDoc(doc(db, "transaksi", idOrUuid));
        return new FirestoreResponse({ msg: "Data berhasil dihapus!" });
    }

    return new FirestoreResponse(
        { msg: "Route transaksi tidak tersedia" },
        404,
    );
};

const handleCart = async (method: string, init?: RequestInit) => {
    if (method === "GET")
        return new FirestoreResponse({ response: await getCarts() });

    if (method === "POST") {
        const body = getBody(init);
        await createByCounter("cart", {
            qty: Number(body.qty),
            barangId: Number(body.barangId),
            transaksiId: Number(body.transaksiId),
        });
        return new FirestoreResponse({ msg: "Data berhasil dibuat!" });
    }

    return new FirestoreResponse({ msg: "Route cart tidak tersedia" }, 404);
};

const handleFirestoreApi = async (url: string, init?: RequestInit) => {
    const parsedUrl = new URL(url);
    const parts = parsedUrl.pathname.replace(/^\/+/, "").split("/");
    const resource = parts[0];
    const method = (init?.method ?? "GET").toUpperCase();

    if (resource === "barang") return handleBarang(parts, method, init);
    if (resource === "user") return handleUser(parts, method, init);
    if (resource === "login" || resource === "forgotPass")
        return handleAuth(resource, init);
    if (resource === "absen") return handleAbsen(parts, method, init);
    if (resource === "transaksi") return handleTransaksi(parts, method, init);
    if (resource === "cart") return handleCart(method, init);

    return new FirestoreResponse({ msg: "Route tidak tersedia" }, 404);
};

export const installFirestoreFetchAdapter = () => {
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
            typeof input === "string" || input instanceof URL
                ? String(input)
                : input.url;

        if (url.includes(LEGACY_API_HOST)) {
            return handleFirestoreApi(
                url,
                init,
            ) as unknown as Promise<Response>;
        }

        return originalFetch(input, init);
    }) as typeof fetch;
};
