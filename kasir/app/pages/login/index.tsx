import AsyncStorage from "@react-native-async-storage/async-storage";
import { createKasirAbsenMasuk } from "@/app/services/attendance";
import { NavigationProp, useFocusEffect } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
    Alert,
    BackHandler,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface props {
    navigation: NavigationProp<any, any>;
}

const Login: React.FC<props> = ({ navigation }) => {
    const [email, setEmail] = useState<string>();
    const [password, setPassword] = useState<string>();
    const [error, setError] = useState<string>();

    useEffect(() => {
        const checkToken = async () => {
            const token = await AsyncStorage.getItem("userId");
            if (token) {
                navigation.navigate("kasir");
                return;
            }
        };
        checkToken();
    }, [navigation]);

    // Handle jika user klik tombol kembali handphone
    useFocusEffect(
        React.useCallback(() => {
            const onBackPress = () => {
                // kalau mau keluar app:
                Alert.alert("Keluar", "Yakin mau keluar aplikasi?", [
                    { text: "Batal", style: "cancel" },
                    { text: "Ya", onPress: () => BackHandler.exitApp() },
                ]);
                return true; // cegah kembali ke login
            };

            const subscription = BackHandler.addEventListener(
                "hardwareBackPress",
                onBackPress,
            );

            return () => subscription.remove(); // hapus listener dengan cara baru
        }, []),
    );
    // end handle tombol kembali

    const handleLogin = async () => {
        if (email && password) {
            const response = await fetch(
                "http://ip-address-legacy:5000/login",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        email: email,
                        password: password,
                    }),
                },
            );
            const json = await response.json();

            if (JSON.stringify(response.status) === "401") {
                setError("Email atau password salah!");
            } else {
                // console.log(json.response.id);

                await AsyncStorage.setItem("userId", String(json.response.id));
                await AsyncStorage.setItem(
                    "userRole",
                    String(json.response.role),
                );
                await createKasirAbsenMasuk(json.response);
                alert("Login sukses");
                navigation.navigate("kasir", { data: json.response });
            }
        } else {
            setError("Isi email dan password!");
        }
    };

    return (
        <SafeAreaView>
            <StatusBar barStyle={"light-content"} backgroundColor={"#1F1F1F"} />
            <ScrollView>
                <View style={styles.containerForm}>
                    <View style={styles.headLogin}>
                        <Text style={styles.headLoginText1}>Halaman Login</Text>
                        <Text style={styles.headLoginText2}>
                            Toko Sembako Jaya Makmur
                        </Text>
                        <Text style={styles.garisHead}></Text>
                    </View>
                    <Text style={styles.textLabel}>Email</Text>
                    <TextInput
                        style={{
                            borderWidth: 1,
                            marginBottom: 5,
                            borderRadius: 5,
                            color: "black"
                        }}
                        keyboardType="email-address"
                        placeholder="Masukan email anda"
                        placeholderTextColor={"black"}
                        onChangeText={(text) => setEmail(text)}
                    />

                    <Text style={styles.textLabel}>Password</Text>
                    <TextInput
                        style={{
                            borderWidth: 1,
                            marginBottom: 5,
                            borderRadius: 5,
                            color: "black"
                        }}
                        keyboardType="default"
                        secureTextEntry
                        placeholder="Masukan password anda"
                        placeholderTextColor={"black"}
                        onChangeText={(text) => setPassword(text)}
                    />

                    <Text style={error ? styles.errorMsg : styles.hidden}>
                        {error}
                    </Text>
                </View>
                {/* End Form */}

                <TouchableOpacity style={styles.button} onPress={handleLogin}>
                    <Text style={{ color: "white" }}>Login</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.buatAkun}
                    onPress={() => navigation.navigate("cekEmail")}
                >
                    <Text style={{ fontSize: 12 }}>Lupa password akun?</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.buatAkun2}
                    onPress={() => navigation.navigate("register")}
                >
                    <Text style={{ color: "#fff" }}>Buat akun dulu</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    containerForm: {
        paddingHorizontal: 15,
        paddingTop: 150,
    },
    headLogin: {
        alignItems: "center",
        marginBottom: 40,
    },
    headLoginText1: {
        fontSize: 30,
        fontWeight: "900",
        marginBottom: 10,
        color: "#FF9B51",
    },
    headLoginText2: {
        fontSize: 20,
        fontWeight: "light",
    },
    garisHead: {
        borderBottomWidth: 3,
        width: "70%",
        marginTop: -10,
    },
    button: {
        backgroundColor: "#FF9B51",
        width: "80%",
        paddingVertical: 15,
        alignItems: "center",
        borderRadius: 9,
        marginTop: 20,
        marginHorizontal: "auto",
    },
    buatAkun: {
        width: "80%",
        paddingVertical: 10,
        alignItems: "flex-end",
        borderRadius: 9,
        marginHorizontal: "auto",
    },
    buatAkun2: {
        width: "80%",
        paddingVertical: 15,
        marginTop: 10,
        alignItems: "center",
        borderRadius: 9,
        marginHorizontal: "auto",
        backgroundColor: "#FF9B51",
    },
    topBar: {
        flexDirection: "row",
        justifyContent: "space-around",
        marginBottom: 30,
    },
    textLabel: {
        fontWeight: "bold",
        fontSize: 18,
        paddingHorizontal: 3,
    },
    errorMsg: {
        fontSize: 18,
        color: "red",
        textAlign: "center",
    },
    hidden: {
        display: "none",
    },
});

export default Login;
