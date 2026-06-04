import Ionicons from "@expo/vector-icons/Ionicons";
import { NavigationProp, RouteProp } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useState } from "react";
import {
    Image,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface props {
    navigation: NavigationProp<any, any>;
    route: RouteProp<any, any>;
}

interface cartType {
    id: number;
    nama: string;
    qty: number;
    harga_jual: number;
}

const ProsesTransaksi: React.FC<props> = ({ navigation, route }) => {
    const [bayar, setBayar] = useState<number>(0);
    const [barang, setBarang] = useState<
        {
            id: number;
            nama: string;
            harga_jual: number;
            stok: number;
        }[]
    >([]);
    // dapat data cart dari halaman tambah transaksi
    const cart: cartType[] = route.params?.cart;
    const totalHarga = route.params?.totalHarga;
    const transaksiId = route.params?.transaksiData;
    const userId = route.params?.userId;
    const userEmail = route.params?.userEmail;
    const username = route.params?.username;
    const userRole = route.params?.userRole;
    const isKasir = userRole === "kasir";
    const isUser = userRole === "user";
    const [namaPelanggan, setNamaPelanggan] = useState<string>(
        isUser ? String(username ?? "") : "",
    );
    const [alamatPelanggan, setAlamatPelanggan] = useState<string>("");
    const [namaKasir, setNamaKasir] = useState<string>(
        isKasir ? String(username ?? "") : "",
    );
    const [buktiBayar, setBuktiBayar] = useState<string>();
    const [buktiBayarUrl, setBuktiBayarUrl] = useState<string>();
    const [isUploadingBukti, setIsUploadingBukti] = useState(false);

    const uploadBuktiBayarToCloudinary = async (imageUri: string) => {
        const formData = new FormData();
        const fileName = imageUri.split("/").pop() ?? "bukti-transfer.jpg";
        const fileType = fileName.split(".").pop() ?? "jpg";

        formData.append("file", {
            uri: imageUri,
            name: fileName,
            type: `image/${fileType}`,
        } as any);

        formData.append("upload_preset", "Cloudinary_my_first_time");
        formData.append("cloud_name", "dmqwrh8nv");

        try {
            setIsUploadingBukti(true);
            const response = await fetch(
                "https://api.cloudinary.com/v1_1/dmqwrh8nv/image/upload",
                {
                    method: "POST",
                    body: formData,
                    headers: {
                        "Content-Type": "multipart/form-data",
                    },
                },
            );
            const json = await response.json();

            if (!response.ok || !json.secure_url) {
                alert("Upload bukti transfer gagal.");
                return;
            }

            setBuktiBayarUrl(json.secure_url);
        } catch (error) {
            console.log(error);
            alert("Terjadi error saat upload bukti transfer.");
        } finally {
            setIsUploadingBukti(false);
        }
    };

    const pickBuktiBayar = async () => {
        const permission =
            await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
            alert("Izin akses galeri diperlukan untuk memilih bukti bayar.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 1,
        });

        if (!result.canceled) {
            const imageUri = result.assets[0].uri;
            setBuktiBayar(imageUri);
            setBuktiBayarUrl(undefined);
            await uploadBuktiBayarToCloudinary(imageUri);
        }
    };

    const getDataBarang = async () => {
        try {
            const response = await fetch(
                "http://ip-address-legacy:5000/barang",
            );
            const barang = await response.json();
            setBarang(barang);
        } catch (error) {
            console.log(error);
        }
    };

    useEffect(() => {
        getDataBarang();
    }, []);

    const createTransaksi = async () => {
        if (isUploadingBukti) {
            alert("Tunggu sampai upload bukti bayar selesai.");
            return;
        }

        if (buktiBayar && !buktiBayarUrl) {
            alert("Bukti bayar belum berhasil diupload.");
            return;
        }

        await fetch(`http://ip-address-legacy:5000/transaksi/${transaksiId}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                bayarPelanggan: bayar,
                totalHarga: totalHarga,
                namaPelanggan: namaPelanggan,
                namaKasir: isKasir ? namaKasir : null,
                alamatPelanggan: isUser ? alamatPelanggan : null,
                buktiBayarUrl: buktiBayarUrl ?? null,
                userId: userId,
                userEmail: userEmail,
            }),
        });

        await Promise.all(
            cart.map((item: any) =>
                fetch("http://ip-address-legacy:5000/cart", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        qty: item.qty,
                        transaksiId: transaksiId,
                        barangId: item.id,
                    }),
                }),
            ),
        );

        await Promise.all(
            cart.map((item: any) => {
                const foundBarang = barang.find((e) => e.id === item.id);

                if (!foundBarang) {
                    alert("barang tidak ditemukan");
                    return Promise.resolve();
                }

                return fetch(
                    `http://ip-address-legacy:5000/barang/${item.id}`,
                    {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            stok: foundBarang.stok - item.qty,
                        }),
                    },
                );
            }),
        );
        navigation.navigate("history-transaksi");
    };

    return (
        <SafeAreaView>
            {cart.map((item, index) => (
                <View key={index} style={styles.containerBarang}>
                    <Text>{item.nama}</Text>
                    <Text>{item.qty} x</Text>
                    <Text>{item.harga_jual}</Text>
                </View>
            ))}
            <Text style={styles.containerBarang}>Total : Rp.{totalHarga}</Text>
            <View style={{ paddingHorizontal: 12, marginTop: 8 }}>
                <Text>Nama Pelanggan :</Text>
                <TextInput
                    style={{
                        borderWidth: 1,
                        marginBottom: 5,
                        borderRadius: 5,
                        color: "black",
                    }}
                    value={namaPelanggan}
                    onChangeText={(text) => setNamaPelanggan(text)}
                    keyboardType="default"
                    placeholder="Nama Pelanggan"
                    placeholderTextColor={"black"}
                />

                {isUser ? (
                    <View>
                        <Text>Alamat Pelanggan :</Text>
                        <TextInput
                            style={{
                                borderWidth: 1,
                                marginBottom: 5,
                                borderRadius: 5,
                                minHeight: 70,
                                textAlignVertical: "top",
                                color: "black",
                            }}
                            value={alamatPelanggan}
                            onChangeText={(text) => setAlamatPelanggan(text)}
                            keyboardType="default"
                            multiline
                            placeholder="Masukan alamat pelanggan"
                            placeholderTextColor={"black"}
                        />
                    </View>
                ) : null}

                {isKasir ? (
                    <View>
                        <Text>Nama Kasir :</Text>
                        <TextInput
                            style={{
                                borderWidth: 1,
                                marginBottom: 5,
                                borderRadius: 5,
                                color: "black",
                            }}
                            value={namaKasir}
                            onChangeText={(text) => setNamaKasir(text)}
                            keyboardType="default"
                            placeholder="Nama Kasir"
                            placeholderTextColor={"black"}
                        />
                    </View>
                ) : null}
                <Text>Bayar :</Text>
                <TextInput
                    style={{
                        borderWidth: 1,
                        marginBottom: 5,
                        borderRadius: 5,
                        color: "black",
                    }}
                    onChangeText={(text) => setBayar(Number(text))}
                    keyboardType="numeric"
                    placeholder="Bayar"
                    placeholderTextColor={"black"}
                />

                <Text style={styles.textLabel}>
                    Metode Pembayaran Transfer :
                </Text>
                <Text style={{ backgroundColor: "#96e386" }}>
                    DANA {"(+62 857-4117-7350) Ulin Sintia"}
                </Text>
                <Text style={{ backgroundColor: "#96e386" }}>
                    GOPAY {"(+62 857-4117-7350) Ulin Sintia"}
                </Text>
                <Text style={{ backgroundColor: "#96e386" }}>
                    Bank BNI {"(8877726111, Ibu Surti)"}
                </Text>

                <Text style={styles.textLabel}>Bukti Transfer</Text>
                {buktiBayar ? (
                    <Image
                        source={{ uri: buktiBayar }}
                        style={styles.buktiImage}
                    />
                ) : null}

                <TouchableOpacity
                    style={styles.uploadButton}
                    onPress={pickBuktiBayar}
                    disabled={isUploadingBukti}
                >
                    <Ionicons name="camera-outline" size={24} color="black" />
                    <Text style={styles.uploadButtonText}>
                        {isUploadingBukti
                            ? "Mengupload..."
                            : buktiBayarUrl
                              ? "Ganti Bukti Transfer"
                              : "Pilih Bukti Transfer"}
                    </Text>
                </TouchableOpacity>
                <Text>Kembali : Rp.{bayar ? bayar - totalHarga : 0}</Text>
            </View>

            <TouchableOpacity
                style={styles.tambahBarang}
                onPress={() => createTransaksi()}
            >
                <Text style={{ fontSize: 17, color: "white" }}>Bayar</Text>
            </TouchableOpacity>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    textLabel: {
        fontWeight: "600",
        marginBottom: 5,
    },
    uploadButtonText: {
        color: "black",
        fontWeight: "500",
    },
    buktiImage: {
        width: "100%",
        height: 180,
        borderRadius: 10,
        marginTop: 6,
        marginBottom: 10,
    },
    uploadButton: {
        backgroundColor: "#fff",
        width: "100%",
        padding: 10,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 9,
        borderWidth: 1,
        borderColor: "gray",
        flexDirection: "row",
        gap: 8,
    },
    containerBarang: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginTop: 10,
        backgroundColor: "#FFF",
        padding: 5,
        paddingVertical: 15,
        borderRadius: 12,
        paddingHorizontal: 15,
        marginHorizontal: 15,
        elevation: 12,
    },
    tambahBarang: {
        flexDirection: "row",
        borderRadius: 10,
        alignItems: "center",
        backgroundColor: "green",
        gap: 5,
        height: 40,
        paddingHorizontal: 5,
        marginTop: 12,
        width: 250,
        alignSelf: "center",
        justifyContent: "center",
    },
});

export default ProsesTransaksi;
