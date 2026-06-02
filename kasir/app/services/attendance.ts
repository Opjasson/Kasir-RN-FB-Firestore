import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationProp } from "@react-navigation/native";

const API_BASE_URL = "http://ip-address-legacy:5000";

type LoginUser = {
    id: number | string;
    role?: string;
};

type Absen = {
    id?: number | string;
    tanggal?: string;
    jam_keluar?: string | null;
};

const isKasir = (role?: string | null) => role?.toLowerCase() === "kasir";

const getDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

const getTodayKey = () => getDateKey(new Date());

const getAbsenDateKey = (tanggal?: string) => {
    if (!tanggal) return "";

    const date = new Date(tanggal);
    if (isNaN(date.getTime())) return "";

    return getDateKey(date);
};

const getTodayAbsen = async (userId: number | string) => {
    const response = await fetch(`${API_BASE_URL}/absen/${userId}`);
    const absens = (await response.json()) as Absen[];

    if (!response.ok || !Array.isArray(absens)) return null;

    return absens.find(
        (absen) => getAbsenDateKey(absen.tanggal) === getTodayKey(),
    );
};

const getCurrentTime = () => {
    const date = new Date();
    const jam = String(date.getHours()).padStart(2, "0");
    const menit = String(date.getMinutes()).padStart(2, "0");
    const detik = String(date.getSeconds()).padStart(2, "0");

    return `${jam}:${menit}:${detik}`;
};

export const createKasirAbsenMasuk = async (user: LoginUser) => {
    if (!isKasir(user.role)) return;

    const todayAbsen = await getTodayAbsen(user.id);
    if (todayAbsen?.jam_keluar) {
        await AsyncStorage.setItem(
            "lastAbsen",
            String(new Date().toLocaleDateString()),
        );
        await AsyncStorage.removeItem("absenId");
        return;
    }

    if (todayAbsen?.id) {
        await AsyncStorage.setItem("absenId", String(todayAbsen.id));
        return;
    }

    const response = await fetch(`${API_BASE_URL}/absen`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            jam_masuk: getCurrentTime(),
            tanggal: new Date().toISOString(),
            userId: user.id,
        }),
    });
    const json = await response.json();

    if (!response.ok) {
        throw new Error(json?.msg ?? "Gagal membuat absen masuk");
    }

    if (json?.data?.id) {
        await AsyncStorage.setItem("absenId", String(json.data.id));
    }
};

export const createKasirAbsenKeluar = async () => {
    const role = await AsyncStorage.getItem("userRole");
    const userId = await AsyncStorage.getItem("userId");
    const absenId = await AsyncStorage.getItem("absenId");

    if (!isKasir(role) || !userId) return;

    const todayAbsen = await getTodayAbsen(userId);
    if (todayAbsen?.jam_keluar) {
        await AsyncStorage.setItem(
            "lastAbsen",
            String(new Date().toLocaleDateString()),
        );
        await AsyncStorage.removeItem("absenId");
        return;
    }

    const activeAbsenId = absenId ?? todayAbsen?.id;
    if (!activeAbsenId) return;

    const response = await fetch(`${API_BASE_URL}/absen/${activeAbsenId}`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            jam_keluar: getCurrentTime(),
            tunai: 50000,
        }),
    });

    if (!response.ok) {
        throw new Error("Gagal membuat absen keluar");
    }

    await AsyncStorage.setItem(
        "lastAbsen",
        String(new Date().toLocaleDateString()),
    );
};

export const logoutUser = async (navigation: NavigationProp<any, any>) => {
    try {
        await createKasirAbsenKeluar();
    } catch (error) {
        console.log(error);
    } finally {
        await AsyncStorage.multiRemove(["userId", "userRole", "absenId"]);
        navigation.navigate("login");
    }
};
