/**
 * =========================================================================
 * [WEEK 8] : FITUR TO-DO LIST & MANAJEMEN TUGAS KULIAH
 * =========================================================================
 * - Manajemen tugas akademik: tambah tugas, tandai selesai, prioritas, hapus.
 * - Penyimpanan lokal persisten menggunakan AsyncStorage.
 * - UI responsif dengan filter status dan indikator kemajuan.
 * =========================================================================
 */

import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Keyboard,
    Platform,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import TodoItemCard, { TodoCardItem } from "../components/TodoItemCard";
import { INITIAL_COURSES_LIST } from "../data/coursesData";
import { useResponsiveLayout } from "../hooks/useResponsiveLayout";
import { classifyApiError, isAbortError, safeFetchJson } from "../utils/apiClient";
import { loadPersistedTodos, savePersistedTodos } from "../utils/appDataPersistence";
import { sendTaskNotification } from "../utils/notificationService";

// ==========================================
// TIPE DATA & KONSTANTA API
// ==========================================
interface TodoItem {
    id: number;
    title: string;
    completed: boolean;
    course?: string;
    userId?: number;
}

const TODO_PAGE_SIZE = 6;
const COURSE_NAMES = INITIAL_COURSES_LIST.slice(0, 6).map((c) => c.name);

function inferCourseFromTitle(title: string): string {
    const lower = title.toLocaleLowerCase("id-ID");
    const matched = INITIAL_COURSES_LIST.find(
        (c) =>
            lower.includes(c.name.toLocaleLowerCase("id-ID")) ||
            lower.includes(c.code.toLocaleLowerCase("id-ID")),
    );
    return matched ? matched.name : "Tugas Kuliah";
}

// ==========================================
// KOMPONEN IKON SVG
// ==========================================
function ArrowLeftIcon({
    size = 20,
    color = "#FFFFFF",
}: {
    size?: number;
    color?: string;
}) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
            <Path
                d="M19 12H5M5 12L12 19M5 12L12 5"
                stroke={color}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Svg>
    );
}

function RefreshIcon({
    size = 20,
    color = "#FFFFFF",
}: {
    size?: number;
    color?: string;
}) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
            <Path
                d="M21 12A9 9 0 1 1 18.36 5.64L21 8M21 3V8H16"
                stroke={color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Svg>
    );
}

// ==========================================
// HALAMAN UTAMA TODO LIST ASYNC (WEEK 8)
// ==========================================
export default function TodoListScreen() {
    const router = useRouter();
    const { contentMaxWidth, horizontalPadding } = useResponsiveLayout();

    // State Utama
    const [todos, setTodos] = useState<TodoItem[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [refreshing, setRefreshing] = useState<boolean>(false);
    const [inputText, setInputText] = useState<string>("");
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [visibleCount, setVisibleCount] = useState<number>(TODO_PAGE_SIZE);

    // Refs untuk cleanup AbortController & proteksi state setelah unmount
    const isMountedRef = useRef<boolean>(true);
    const fetchAbortControllerRef = useRef<AbortController | null>(null);
    const activeMutationControllersRef = useRef<Set<AbortController>>(new Set());

    useEffect(() => {
        isMountedRef.current = true;
        const mutationControllers = activeMutationControllersRef.current;

        return () => {
            isMountedRef.current = false;
            fetchAbortControllerRef.current?.abort();
            fetchAbortControllerRef.current = null;
            mutationControllers.forEach((controller) => controller.abort());
            mutationControllers.clear();
        };
    }, []);

    const retryFetchTodosRef = useRef<(manual: boolean) => void>(() => {});

    // ----------------------------------------------------
    // FITUR 01 & 02: TAMPILKAN DATA API (GET) & LOADING
    // ----------------------------------------------------
    const fetchTodos = useCallback(async (isManualRefresh = false) => {
        fetchAbortControllerRef.current?.abort();
        const controller = new AbortController();
        fetchAbortControllerRef.current = controller;

        try {
            if (isManualRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            // Jika belum manual refresh, utamakan data yang tersimpan permanen di AsyncStorage
            if (!isManualRefresh) {
                const persisted = await loadPersistedTodos();
                if (!isMountedRef.current || controller.signal.aborted) return;
                if (persisted && persisted.length > 0) {
                    setTodos(persisted);
                    return;
                }
            }

            // JSONPlaceholder supplies task IDs; displayed titles come from the course list.
            const data = await safeFetchJson<TodoItem[]>(
                `/todos?_limit=${COURSE_NAMES.length}`,
                {
                    signal: controller.signal,
                    validate: (payload): payload is TodoItem[] => Array.isArray(payload),
                    scope: "TodoScreen.fetchTodos",
                },
            );
            if (!isMountedRef.current || controller.signal.aborted) return;

            const seededTodos: TodoItem[] = data.map((item, index) => ({
                ...item,
                title: `Review Materi ${COURSE_NAMES[index] ?? "Kuliah"}`,
                course: COURSE_NAMES[index] ?? "Tugas Kuliah",
                completed: false,
            }));
            setTodos(seededTodos);
            void savePersistedTodos(seededTodos);
        } catch (error: unknown) {
            if (isAbortError(error) || controller.signal.aborted || !isMountedRef.current) {
                return;
            }
            const apiErr = classifyApiError(error);
            // FITUR 05: ERROR HANDLING DENGAN TRY/CATCH & ALERT
            Alert.alert(
                "Gagal Memuat Data",
                apiErr.userMessage,
                [
                    {
                        text: "Coba Lagi",
                        onPress: () => retryFetchTodosRef.current(isManualRefresh),
                    },
                    { text: "Tutup", style: "cancel" },
                ],
            );
        } finally {
            if (fetchAbortControllerRef.current === controller) {
                fetchAbortControllerRef.current = null;
                if (isMountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }
    }, []);

    useEffect(() => {
        retryFetchTodosRef.current = (manual: boolean) => {
            void fetchTodos(manual);
        };
    }, [fetchTodos]);

    useEffect(() => {
        // Load initial tasks asynchronously so setState is not called synchronously in effect body.
        const timer = setTimeout(() => {
            void fetchTodos();
        }, 0);

        return () => {
            clearTimeout(timer);
            fetchAbortControllerRef.current?.abort();
            fetchAbortControllerRef.current = null;
        };
    }, [fetchTodos]);

    // ----------------------------------------------------
    // FITUR 03: MENAMBAHKAN TODO (POST)
    // Input teks -> Kirim POST ke API -> Masuk ke daftar
    // ----------------------------------------------------
    const handleAddTodo = async () => {
        const trimmedTitle = inputText.trim();
        if (!trimmedTitle) {
            Alert.alert(
                "Perhatian",
                "Ketikkan judul tugas baru terlebih dahulu.",
            );
            return;
        }

        const course = inferCourseFromTitle(trimmedTitle);

        const controller = new AbortController();
        activeMutationControllersRef.current.add(controller);

        try {
            setIsSubmitting(true);
            Keyboard.dismiss();

            // Kirim request POST via safeFetchJson (ENV.apiBaseUrl + timeout + validasi)
            let createdId = Date.now();
            try {
                const createdResponse = await safeFetchJson<{ id?: number }>("/todos", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                    body: JSON.stringify({
                        title: trimmedTitle,
                        completed: false,
                        userId: 1,
                    }),
                    signal: controller.signal,
                    validate: (payload): payload is { id?: number } =>
                        typeof payload === "object" && payload !== null,
                    scope: "TodoScreen.handleAddTodo",
                });
                if (typeof createdResponse.id === "number") {
                    createdId = Date.now();
                }
            } catch (apiError) {
                if (isAbortError(apiError) || controller.signal.aborted) {
                    return;
                }
                // Tetap simpan secara lokal ke AsyncStorage walau mock API lambat
            }
            if (!isMountedRef.current || controller.signal.aborted) return;

            // Tambahkan item baru langsung ke bagian teratas daftar & simpan permanen
            const newItem: TodoItem = {
                id: createdId,
                title: trimmedTitle,
                completed: false,
                course,
                userId: 1,
            };

            setTodos((prev) => {
                const updated = [newItem, ...prev];
                void savePersistedTodos(updated);
                return updated;
            });
            setInputText("");

            // Picu Push Notification untuk tugas kuliah baru (Week 10)
            sendTaskNotification(trimmedTitle, { id: newItem.id }).catch(() => {});
        } catch (error: unknown) {
            if (isAbortError(error) || controller.signal.aborted || !isMountedRef.current) {
                return;
            }
            const apiErr = classifyApiError(error);
            Alert.alert("Gagal Menambah Tugas", apiErr.userMessage);
        } finally {
            activeMutationControllersRef.current.delete(controller);
            if (isMountedRef.current) {
                setIsSubmitting(false);
            }
        }
    };

    // ----------------------------------------------------
    // FITUR 04: UBAH STATUS TUGAS (CENTANG / TOGGLE DENGAN PATCH)
    // Klik centang -> status berubah -> kirim PATCH ke server
    // [WEEK 13 - TASK 02] Distabilkan dengan useCallback agar TodoItemCard memo tidak re-render
    // ----------------------------------------------------
    const handleToggleTodo = useCallback(
        async (todo: TodoCardItem) => {
            const nextStatus = !todo.completed;

            // 1. Langsung update status di layar & simpan ke AsyncStorage
            setTodos((prev) => {
                const updated = prev.map((item) =>
                    item.id === todo.id ? { ...item, completed: nextStatus } : item,
                );
                void savePersistedTodos(updated);
                return updated;
            });

            // 2. Kirim update ke server API via PATCH di background
            const controller = new AbortController();
            activeMutationControllersRef.current.add(controller);

            try {
                const targetId = todo.id <= 200 ? todo.id : 1;
                await safeFetchJson(`/todos/${targetId}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                    body: JSON.stringify({
                        completed: nextStatus,
                    }),
                    signal: controller.signal,
                    scope: "TodoScreen.handleToggleTodo",
                });
            } catch {
                // Status sudah tersimpan secara lokal di AsyncStorage
            } finally {
                activeMutationControllersRef.current.delete(controller);
            }
        },
        [],
    );

    // ----------------------------------------------------
    // FITUR HAPUS TUGAS (DELETE LANGSUNG + PERSIST)
    // ----------------------------------------------------
    const handleDeleteTodo = useCallback(async (todoId: number) => {
        // 1. Langsung hapus dari daftar di layar & simpan ke AsyncStorage
        setTodos((prev) => {
            const updated = prev.filter((item) => item.id !== todoId);
            void savePersistedTodos(updated);
            return updated;
        });

        // 2. Kirim request DELETE ke server API di background
        const controller = new AbortController();
        activeMutationControllersRef.current.add(controller);

        try {
            const targetId = todoId <= 200 ? todoId : 1;
            await safeFetchJson(`/todos/${targetId}`, {
                method: "DELETE",
                signal: controller.signal,
                scope: "TodoScreen.handleDeleteTodo",
            });
        } catch {
            // Mock API tidak memblokir hapus lokal
        } finally {
            activeMutationControllersRef.current.delete(controller);
        }
    }, []);

    // [WEEK 13 - TASK 02] Memoize slice data & callback FlatList untuk mencegah re-render saat mengetik
    const visibleTodos = useMemo(
        () => todos.slice(0, visibleCount),
        [todos, visibleCount],
    );

    const keyExtractorTodo = useCallback((item: TodoItem) => String(item.id), []);

    const handleLoadMoreTodos = useCallback(() => {
        setVisibleCount((prev) => Math.min(prev + TODO_PAGE_SIZE, todos.length));
    }, [todos.length]);

    const handleRefreshTodos = useCallback(() => {
        setVisibleCount(TODO_PAGE_SIZE);
        fetchTodos(true);
    }, [fetchTodos]);

    const renderTodoItem = useCallback(
        ({ item }: { item: TodoItem }) => (
            <TodoItemCard
                todo={item}
                onToggle={handleToggleTodo}
                onDelete={handleDeleteTodo}
            />
        ),
        [handleToggleTodo, handleDeleteTodo],
    );

    return (
        <View style={styles.outerContainer}>
            <View style={[styles.screenWrapper, { maxWidth: contentMaxWidth }]}>
                <SafeAreaView
                    style={styles.safeArea}
                    edges={["top", "bottom", "left", "right"]}
                >
                    {/* ==========================================
              HEADER PERSIS TARGET UI MOBILE
          ========================================== */}
                    <View style={styles.header}>
                        <Pressable
                            style={styles.headerBackBtn}
                            onPress={() => router.replace("/dashboard")}
                            accessibilityLabel="Kembali ke Dashboard"
                        >
                            <ArrowLeftIcon size={20} color="#FFFFFF" />
                        </Pressable>

                        <View style={styles.headerTitleContainer}>
                            <Text style={styles.headerTitle}>
                                Todo List App
                            </Text>
                        </View>

                        {/* FITUR 06: REFRESH DATA (TOMBOL RELOAD) */}
                        <Pressable
                            style={styles.headerReloadBtn}
                            onPress={() => fetchTodos(true)}
                            disabled={refreshing || loading}
                            accessibilityLabel="Reload Data API"
                        >
                            {refreshing ? (
                                <ActivityIndicator
                                    size="small"
                                    color="#FFFFFF"
                                />
                            ) : (
                                <RefreshIcon size={20} color="#FFFFFF" />
                            )}
                        </Pressable>
                    </View>

                    {/* ==========================================
              KONTEN SESUAI TAB
          ========================================== */}
                    <View style={styles.contentBody}>
                            {/* FITUR 03: FORM INPUT TEKS & TOMBOL + TAMBAH */}
                            <View style={styles.inputContainer}>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="Tambah tugas kuliah baru..."
                                    placeholderTextColor="#94A3B8"
                                    value={inputText}
                                    onChangeText={setInputText}
                                    onSubmitEditing={handleAddTodo}
                                    returnKeyType="done"
                                />
                                <Pressable
                                    style={[
                                        styles.addButton,
                                        isSubmitting &&
                                            styles.addButtonDisabled,
                                    ]}
                                    onPress={handleAddTodo}
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? (
                                        <ActivityIndicator
                                            size="small"
                                            color="#FFFFFF"
                                        />
                                    ) : (
                                        <Text style={styles.addButtonText}>
                                            + Tambah
                                        </Text>
                                    )}
                                </Pressable>
                            </View>

                            {/* FITUR 02: LOADING INDICATOR */}
                            {loading ? (
                                <View style={styles.loadingContainer}>
                                    <ActivityIndicator
                                        size="large"
                                        color="#0284C7"
                                    />
                                    <Text style={styles.loadingText}>
                                        Memuat data dari server...
                                    </Text>
                                </View>
                            ) : (
                                <FlatList
                                    data={visibleTodos}
                                    keyExtractor={keyExtractorTodo}
                                    style={styles.scrollList}
                                    contentContainerStyle={[
                                        styles.scrollContent,
                                        { paddingHorizontal: horizontalPadding },
                                    ]}
                                    showsVerticalScrollIndicator={false}
                                    initialNumToRender={TODO_PAGE_SIZE}
                                    maxToRenderPerBatch={TODO_PAGE_SIZE}
                                    windowSize={5}
                                    removeClippedSubviews={Platform.OS !== "web"}
                                    onEndReached={handleLoadMoreTodos}
                                    onEndReachedThreshold={0.4}
                                    refreshControl={
                                        <RefreshControl
                                            refreshing={refreshing}
                                            onRefresh={handleRefreshTodos}
                                            colors={["#0284C7", "#F97316"]}
                                        />
                                    }
                                    ListEmptyComponent={
                                        <View style={styles.emptyContainer}>
                                            <Text style={styles.emptyTitle}>
                                                Belum Ada Tugas
                                            </Text>
                                            <Text style={styles.emptyDesc}>
                                                Ketik tugas baru di atas atau
                                                tekan tombol refresh.
                                            </Text>
                                        </View>
                                    }
                                    ListFooterComponent={
                                        visibleCount < todos.length ? (
                                            <Pressable
                                                style={styles.loadMoreTodoBtn}
                                                onPress={handleLoadMoreTodos}
                                            >
                                                <Text
                                                    style={
                                                        styles.loadMoreTodoBtnText
                                                    }
                                                >
                                                    Muat Lebih Banyak (
                                                    {todos.length -
                                                        visibleCount}{" "}
                                                    tersisa)
                                                </Text>
                                            </Pressable>
                                        ) : undefined
                                    }
                                    renderItem={renderTodoItem}
                                />
                            )}
                    </View>
                </SafeAreaView>
            </View>
        </View>
    );
}

// ==========================================
// STYLING DETAIL (SESUAI TARGET UI MOBILE)
// ==========================================
const styles = StyleSheet.create({
    outerContainer: {
        flex: 1,
        backgroundColor: "#0F172A",
        alignItems: "center",
        justifyContent: "center",
    },
    screenWrapper: {
        width: "100%",
        maxWidth: 480,
        flex: 1,
        backgroundColor: "#F8FAFC",
        ...Platform.select({
            web: {
                height: "100vh" as any,
                boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
            },
        }),
    },
    safeArea: {
        flex: 1,
        display: "flex",
        flexDirection: "column",
    },

    // Header Biru Dongker
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#0F2850",
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    headerBackBtn: {
        padding: 6,
        borderRadius: 8,
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    headerTitleContainer: {
        alignItems: "center",
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: "#FFFFFF",
    },
    headerReloadBtn: {
        padding: 6,
        borderRadius: 8,
        backgroundColor: "rgba(255,255,255,0.12)",
    },

    // Body
    contentBody: {
        flex: 1,
    },

    // Input & Tombol Tambah
    inputContainer: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 10,
        backgroundColor: "#FFFFFF",
        borderBottomWidth: 1,
        borderBottomColor: "#E2E8F0",
    },
    textInput: {
        flex: 1,
        height: 44,
        backgroundColor: "#F8FAFC",
        borderRadius: 8,
        paddingHorizontal: 14,
        fontSize: 14,
        color: "#0F172A",
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    addButton: {
        backgroundColor: "#F97316",
        height: 44,
        paddingHorizontal: 16,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    addButtonDisabled: {
        opacity: 0.7,
    },
    addButtonText: {
        color: "#FFFFFF",
        fontWeight: "700",
        fontSize: 14,
    },

    // Loading
    loadingContainer: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
    },
    loadingText: {
        marginTop: 14,
        fontSize: 14,
        color: "#64748B",
    },

    // List
    scrollList: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 24,
    },

    // Todo Card
    todoCard: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderRadius: 10,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    todoCardCompleted: {
        backgroundColor: "#F8FAFC",
        opacity: 0.8,
    },
    todoCheckArea: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 5,
        borderWidth: 1.8,
        borderColor: "#10B981",
        alignItems: "center",
        justifyContent: "center",
        marginRight: 12,
        backgroundColor: "#FFFFFF",
    },
    checkboxChecked: {
        backgroundColor: "#ECFDF5",
        borderColor: "#10B981",
    },
    todoTitle: {
        flex: 1,
        fontSize: 14,
        color: "#1E293B",
        lineHeight: 20,
    },
    todoTitleCompleted: {
        color: "#94A3B8",
        textDecorationLine: "line-through",
    },
    deleteBtn: {
        padding: 8,
        borderRadius: 6,
        backgroundColor: "#F0FDFA",
        borderWidth: 1,
        borderColor: "#CCFBF1",
        marginLeft: 8,
    },

    // Empty State
    emptyContainer: {
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 40,
        paddingHorizontal: 20,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: "600",
        color: "#475569",
        marginBottom: 6,
    },
    emptyDesc: {
        fontSize: 13,
        color: "#94A3B8",
        textAlign: "center",
    },
    loadMoreTodoBtn: {
        alignSelf: "center",
        marginTop: 8,
        backgroundColor: "#0F2850",
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
    },
    loadMoreTodoBtnText: {
        color: "#FFFFFF",
        fontSize: 12.5,
        fontWeight: "700",
    },

});
