import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import { randomUUID } from "expo-crypto";

const origin = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
const sessionKey = "cafehub.mobile.session";
const palette = {
  espresso: "#3D1C02", accent: "#A6451C", cream: "#FDF8F3",
  paper: "#FFFFFF", line: "#EBDDD0", muted: "#785E4C", chip: "#F3E8DA",
};
const amenities = [["quiet", "Quiet"], ["wifi", "Wi-Fi"], ["outdoorSeating", "Outdoor"], ["accessible", "Accessible"]];
const statusLabels = { PENDING: "Awaiting acceptance", ACCEPTED: "Accepted", PREPARING: "Preparing", READY: "Ready for pickup", COMPLETED: "Picked up", REJECTED: "Rejected", CANCELLED: "Cancelled" };
const money = (amount, currency = "IRR") => `${new Intl.NumberFormat().format(amount)} ${currency}`;

async function request(path, { session, method = "GET", body, headers = {} } = {}) {
  if (!origin) throw new Error("Set EXPO_PUBLIC_API_URL to the address of the CaféHub server.");
  const response = await fetch(origin + path, {
    method,
    headers: {
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(result?.error || "Could not connect to CaféHub."), { status: response.status });
  return result;
}

function Action({ label, onPress, outline = false, disabled = false, selected }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled} onPress={onPress} style={[styles.button, outline && styles.outline, disabled && styles.disabled]}>
      <Text style={outline ? styles.outlineText : styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function CafeHub() {
  const [tab, setTab] = useState("Discover");
  const [session, setSession] = useState(null);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [amenityFilters, setAmenityFilters] = useState([]);
  const [cafes, setCafes] = useState(null);
  const [menu, setMenu] = useState(null);
  const [lines, setLines] = useState({});
  const [quote, setQuote] = useState(null);
  const [orders, setOrders] = useState([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState("signin");
  const [requestedRole, setRequestedRole] = useState("");
  const [approvalInfo, setApprovalInfo] = useState(null);
  const [pendingToken, setPendingToken] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const cartSaveTimer = useRef(null);
  const passwordInput = useRef(null);

  function report(failure) {
    setError(failure.message);
    if (failure.status === 401) {
      setSession(null);
      setOrders([]);
      void SecureStore.deleteItemAsync(sessionKey).catch(() => {});
    }
  }

  async function run(task) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) { report(failure); }
    finally { locked.current = false; setBusy(false); }
  }

  async function search(filters = amenityFilters) {
    const params = new URLSearchParams({ q: query, city, ...Object.fromEntries(filters.map(key => [key, "YES"])) });
    setCafes(await request(`/api/catalog?${params}`));
  }

  useEffect(() => {
    void run(async () => {
      const saved = await SecureStore.getItemAsync(sessionKey);
      if (saved) setSession(JSON.parse(saved));
      await search();
    });
  }, []);

  useEffect(() => {
    if (tab !== "Orders" || !session || session.approvalStatus && session.approvalStatus !== "APPROVED") return;
    let active = true;
    async function refresh() {
      try {
        const result = await request("/api/orders/mine", { session });
        if (active) setOrders(result);
      } catch (failure) { if (active) report(failure); }
    }
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [tab, session]);

  useEffect(() => {
    if (!session) { setApprovalInfo(null); return; }
    let active = true;
    setApprovalInfo(undefined);
    void request("/api/account/approval-status", { session })
      .then(result => { if (active) setApprovalInfo(result); })
      .catch(failure => { if (active) report(failure); });
    return () => { active = false; };
  }, [session]);

  const canOrder = !session || (
    session.approvalStatus === "APPROVED" && approvalInfo !== undefined &&
    approvalInfo?.accountApplication?.requestedRole !== "CAFE_OWNER"
  );

  useEffect(() => {
    if (!session || !menu || !canOrder) return;
    const selected = Object.values(lines).filter(line => line.quantity > 0);
    clearTimeout(cartSaveTimer.current);
    cartSaveTimer.current = setTimeout(() => {
      void request("/api/orders", { session, method: "POST", body: { action: "cart", cafeId: menu.id, lines: selected } }).catch(report);
    }, 250);
    return () => clearTimeout(cartSaveTimer.current);
  }, [lines, menu, session, canOrder]);

  function openCafe(cafe) {
    function load() {
      void run(async () => {
        const result = await request(`/api/catalog/${encodeURIComponent(cafe.slug)}/menu`);
        if (session && canOrder) {
          const saved = await request("/api/orders", { session });
          if (saved.cart?.checkedOut) setTab("Orders");
          else if (saved.cart?.cafeId === result.id) setLines(Object.fromEntries(saved.cart.lines.map(line => [line.itemId, line])));
          else if (saved.cart?.lines?.length) {
            Alert.alert("Replace saved cart?", "Your current cart belongs to another café.", [
              { text: "Keep cart", style: "cancel" },
              { text: "Start new order", onPress: () => { setLines({}); setQuote(null); setMenu(result); } },
            ]);
            return;
          } else setLines({});
        } else if (result.id !== menu?.id) setLines({});
        setQuote(null);
        setMenu(result);
      });
    }
    if (menu?.id !== cafe.id && Object.values(lines).some(line => line.quantity > 0)) {
      Alert.alert("Start a new order?", "This café will replace the items in your current cart.", [
        { text: "Keep cart", style: "cancel" }, { text: "Start new order", onPress: load },
      ]);
    } else load();
  }

  function editLine(item, update) {
    if (!canOrder) return;
    setQuote(null);
    setLines(current => {
      const line = current[item.id] || { itemId: item.id, quantity: 0, modifiers: [] };
      return { ...current, [item.id]: update(line) };
    });
  }

  function placeOrder() {
    if (!session) { setTab("Account"); return; }
    if (!canOrder) { setTab("Account"); setError("Ordering is available after approval for customer accounts. / سفارش پس از تأیید حساب مشتری فعال می‌شود."); return; }
    const selected = Object.values(lines).filter(line => line.quantity > 0);
    if (!selected.length) return;
    void run(async () => {
      if (!quote) {
        const result = await request("/api/orders", { session, method: "POST", body: { action: "cart", cafeId: menu.id, lines: selected } });
        setQuote({ ...result, key: randomUUID() });
        return;
      }
      try {
        await request("/api/orders", { session, method: "POST", body: {
          action: "create", cartRevision: quote.revision, quoteHash: quote.quoteHash,
        }, headers: { "Idempotency-Key": quote.key } });
      } catch (failure) {
        if (failure.status === 409) setQuote(null);
        throw failure;
      }
      setLines({});
      setQuote(null);
      setMenu(null);
      setTab("Orders");
    });
  }

  function signIn() {
    void run(async () => {
      const result = await request("/api/auth/login", { method: "POST", body: { email: email.trim(), password, client: "mobile" } });
      if (result.twoFactorRequired) {
        setPendingToken(result.pendingToken);
        setPassword("");
        setError("Enter an authenticator or recovery code to finish signing in.");
        return;
      }
      await SecureStore.setItemAsync(sessionKey, JSON.stringify(result));
      setSession(result);
      setPassword("");
      setShowPassword(false);
      setTab(result.approvalStatus && result.approvalStatus !== "APPROVED" ? "Account" : menu ? "Discover" : "Orders");
    });
  }

  function verifyTwoFactor() {
    void run(async () => {
      const result = await request("/api/auth/two-factor/verify", { method: "POST", body: { pendingToken, code: twoFactorCode, client: "mobile" } });
      await SecureStore.setItemAsync(sessionKey, JSON.stringify(result));
      setSession(result);
      setPendingToken("");
      setTwoFactorCode("");
      setTab(result.approvalStatus && result.approvalStatus !== "APPROVED" ? "Account" : menu ? "Discover" : "Orders");
    });
  }

  function signUp() {
    void run(async () => {
      const result = await request("/api/auth/register", { method: "POST", body: { name: displayName.trim(), email: email.trim(), password, requestedRole, client: "mobile" } });
      await SecureStore.setItemAsync(sessionKey, JSON.stringify(result));
      setSession(result);
      setPassword("");
      setShowPassword(false);
      setAuthMode("signin");
      setTab("Account");
    });
  }

  const itemCount = Object.values(lines).reduce((sum, line) => sum + line.quantity, 0);
  return (
    <SafeAreaView style={styles.shell}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        {tab === "Discover" && !menu && <>
          <Text accessibilityRole="header" style={styles.heading}>Discover cafés</Text>
          <Text style={styles.muted}>Find a spot for your next coffee.</Text>
          <TextInput accessibilityLabel="Search cafés" placeholder="Search cafés" value={query} onChangeText={setQuery} onSubmitEditing={() => run(search)} style={styles.input} />
          <TextInput accessibilityLabel="City" placeholder="City" value={city} onChangeText={setCity} onSubmitEditing={() => run(search)} style={styles.input} />
          <View style={styles.row}>{amenities.map(([key, label]) => {
            const active = amenityFilters.includes(key);
            return <Action key={key} label={label} outline={!active} selected={active} disabled={busy} onPress={() => {
              const next = active ? amenityFilters.filter(value => value !== key) : [...amenityFilters, key];
              setAmenityFilters(next);
              void run(() => search(next));
            }} />;
          })}</View>
          <Action label="Search" disabled={busy} onPress={() => run(search)} />
          {cafes && <Text style={styles.eyebrow}>{cafes.length} {cafes.length === 1 ? "café found" : "cafés found"}</Text>}
          {cafes?.map(cafe => (
            <Pressable accessibilityRole="button" key={cafe.id} disabled={busy} onPress={() => openCafe(cafe)} style={styles.card}>
              <View style={styles.cover}><Text style={styles.coverIcon}>☕</Text></View>
              <View style={styles.cardBody}>
                <Text style={styles.title}>{cafe.name}</Text>
                <Text style={styles.muted}>{cafe.address} · {cafe.city}</Text>
                <View style={styles.row}>{amenities.filter(([key]) => cafe[key] === "YES").map(([key, name]) => <Text style={styles.chip} key={key}>{name}</Text>)}</View>
              </View>
            </Pressable>
          ))}
        </>}
        {tab === "Discover" && menu && <>
          <Action label="‹ Discover" outline onPress={() => {
            if (!itemCount) { setMenu(null); return; }
            Alert.alert("Leave this menu?", "Your selected items will be cleared.", [
              { text: "Stay here", style: "cancel" },
              { text: "Leave menu", onPress: () => { setMenu(null); setLines({}); setQuote(null); } },
            ]);
          }} />
          <View style={styles.cover}><Text style={styles.coverIcon}>☕</Text></View>
          <Text accessibilityRole="header" style={styles.heading}>{menu.name}</Text>
          <Text>{menu.description}</Text>
          <Text style={styles.muted}>{menu.address} · {menu.city}</Text>
          {menu.latitude != null && menu.longitude != null && <Action label="Directions ↗" outline onPress={() => {
            Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${menu.latitude},${menu.longitude}`).catch(report);
          }} />}
          <Text style={styles.eyebrow}>Menu · Pickup</Text>
          {menu.categories.map(category => <View style={styles.cardBody} key={category.id}>
            <Text style={styles.title}>{category.name}</Text>
            {category.items.map(item => {
              const line = lines[item.id];
              const quantity = line?.quantity || 0;
              return <View style={styles.item} key={item.id}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.muted}>{item.description}</Text>
                <Text>{money(item.priceMinor, item.currency)}</Text>
                {quantity > 0 && item.modifierGroups.map(group => <View key={group.id} style={styles.item}>
                  <Text>{group.name}{group.minSelect > 0 ? ` · select at least ${group.minSelect}` : ""}</Text>
                  <View style={styles.row}>{group.options.map(option => {
                    const chosen = line.modifiers.includes(option.id);
                    return <Action key={option.id} label={option.priceDeltaMinor ? `${option.name} · ${money(option.priceDeltaMinor, item.currency)}` : option.name}
                      selected={chosen} outline={!chosen} disabled={busy || !canOrder} onPress={() => editLine(item, value => {
                        const inGroup = group.options.map(entry => entry.id);
                        const groupSelections = value.modifiers.filter(id => inGroup.includes(id));
                        if (chosen) return { ...value, modifiers: value.modifiers.filter(id => id !== option.id) };
                        if (group.maxSelect === 1) return { ...value, modifiers: [...value.modifiers.filter(id => !inGroup.includes(id)), option.id] };
                        if (groupSelections.length >= group.maxSelect) return value;
                        return { ...value, modifiers: [...value.modifiers, option.id] };
                      })} />;
                  })}</View>
                </View>)}
                <View style={styles.row}>
                  {quantity > 0 && <Action label={`Remove one ${item.name}`} outline disabled={busy || !canOrder} onPress={() => editLine(item, value => ({ ...value, quantity: quantity - 1 }))} />}
                  <Action label={quantity ? `Add one · ${quantity} selected` : "Add to order"} outline disabled={busy || !canOrder || quantity >= 20} onPress={() => editLine(item, value => ({ ...value, quantity: quantity + 1 }))} />
                </View>
              </View>;
            })}
          </View>)}
          {quote && <View style={[styles.card, styles.cardBody]}>
            <Text style={styles.title}>Review pickup order</Text>
            {quote.lines.map((line, index) => <Text key={index}>{line.quantity} × {line.name} · {money(line.total, line.currency)}</Text>)}
            <Text>Pay at pickup · {money(quote.total, quote.currency)}</Text>
          </View>}
          {!canOrder && <Text style={styles.notice}>Ordering is available after approval for customer accounts. / سفارش پس از تأیید حساب مشتری فعال می‌شود.</Text>}
          <Action label={quote ? "Place pickup order" : `Review order · ${itemCount}`} disabled={busy || !canOrder || !itemCount} onPress={placeOrder} />
        </>}
        {tab === "Orders" && session?.approvalStatus && session.approvalStatus !== "APPROVED" ? <View style={styles.cardBody}><Text accessibilityRole="header" style={styles.heading}>Approval status / وضعیت تأیید</Text><Text style={styles.muted}>Your request is waiting for approval. / درخواست شما در انتظار تأیید است.</Text>{approvalInfo?.accountApplication?.decisionReason ? <Text style={styles.notice}>{approvalInfo.accountApplication.decisionReason}</Text> : null}</View> : tab === "Orders" && <>
          <Text accessibilityRole="header" style={styles.heading}>Your orders</Text>
          {!session && <Action label="Sign in to track an order" onPress={() => setTab("Account")} />}
          {session && orders.length === 0 && <Text style={styles.muted}>No pickup orders yet.</Text>}
          {session && orders.map(order => <View key={order.id} style={[styles.card, styles.cardBody]}>
            <Text style={styles.title}>{order.cafe.name}</Text>
            <Text style={styles.eyebrow}>{statusLabels[order.status] || order.status}</Text>
            {order.lines.map(line => <Text key={line.id}>{line.quantity} × {line.itemName}</Text>)}
            <Text>{money(order.totalMinor)} · {order.paymentStatus === "SETTLED" ? "Paid" : "Pay at pickup"}</Text>
            {order.status === "PENDING" && <Action outline label="Cancel order" disabled={busy} onPress={() => run(async () => {
              const changed = await request(`/api/orders/${order.id}`, { method: "PATCH", session, body: { action: "cancel" } });
              setOrders(current => current.map(value => value.id === order.id ? { ...value, status: changed.status } : value));
            })} />}
          </View>)}
        </>}
        {tab === "Account" && <>
          <Text accessibilityRole="header" style={styles.heading}>{session ? "Your account" : "Sign in"}</Text>
          {session ? <>
            <Text style={styles.title}>{session.name}</Text>
            {session.approvalStatus && session.approvalStatus !== "APPROVED" && <View style={styles.cardBody}><Text style={styles.eyebrow}>Approval status / وضعیت تأیید</Text><Text>{session.approvalStatus === "REJECTED" ? "Your request was not approved / درخواست شما تأیید نشد" : "Your request is waiting for approval / درخواست شما در انتظار تأیید است"}</Text>{approvalInfo?.accountApplication?.decisionReason ? <Text style={styles.notice}>{approvalInfo.accountApplication.decisionReason}</Text> : null}</View>}
            <Action label="Sign out" outline disabled={busy} onPress={() => run(async () => {
              await request("/api/auth/logout", { session, method: "POST", body: {} });
              await SecureStore.deleteItemAsync(sessionKey);
              setSession(null); setApprovalInfo(null); setOrders([]); setLines({}); setQuote(null); setMenu(null);
            })} />
          </> : <>
            {pendingToken ? <>
              <Text style={styles.muted}>Use an authenticator code or one recovery code.</Text>
              <TextInput accessibilityLabel="Authenticator or recovery code" placeholder="Authenticator or recovery code" value={twoFactorCode} onChangeText={setTwoFactorCode} autoCapitalize="characters" autoComplete="one-time-code" style={styles.input} />
              <Action label="Verify and sign in" disabled={busy || !twoFactorCode} onPress={verifyTwoFactor} />
              <Action label="Back to password" outline disabled={busy} onPress={() => { setPendingToken(""); setTwoFactorCode(""); setError(""); }} />
            </> : <>
              <View style={styles.row}>
                <Action label="Sign in / ورود" outline={authMode !== "signin"} selected={authMode === "signin"} disabled={busy} onPress={() => { setAuthMode("signin"); setError(""); }} />
                <Action label="Create account / ساخت حساب" outline={authMode !== "register"} selected={authMode === "register"} disabled={busy} onPress={() => { setAuthMode("register"); setError(""); }} />
              </View>
              {authMode === "register" && <>
                <TextInput accessibilityLabel="Display name / نام نمایشی" placeholder="Display name / نام نمایشی" value={displayName} onChangeText={setDisplayName} maxLength={100} style={styles.input} />
                <Text style={styles.muted}>Choose a role / نقش را انتخاب کنید</Text>
                <View style={styles.row}><Action label="Customer / مشتری" selected={requestedRole === "CUSTOMER"} outline={requestedRole !== "CUSTOMER"} disabled={busy} onPress={() => setRequestedRole("CUSTOMER")} /><Action label="Café owner / مالک کافه" selected={requestedRole === "CAFE_OWNER"} outline={requestedRole !== "CAFE_OWNER"} disabled={busy} onPress={() => setRequestedRole("CAFE_OWNER")} /></View>
                <Text style={styles.muted}>Order from cafés and use customer features. / از کافه‌ها سفارش دهید و از امکانات مشتری استفاده کنید.</Text>
                <Text style={styles.muted}>Request access to create and manage your cafés. / برای ایجاد و مدیریت کافه‌های خود درخواست دسترسی دهید.</Text>
              </>}
              <TextInput accessibilityLabel="Email" placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" inputMode="email" autoComplete="email" style={styles.input} />
              <TextInput ref={passwordInput} accessibilityLabel="Password / گذرواژه" placeholder="Password / گذرواژه" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete={authMode === "register" ? "new-password" : "current-password"} style={styles.input} />
              <Action label={showPassword ? "Hide password / پنهان کردن گذرواژه" : "Show password / نمایش گذرواژه"} outline disabled={busy} onPress={() => { setShowPassword(value => !value); passwordInput.current?.focus(); }} />
              {authMode === "register" ? <><Text style={styles.muted}>New accounts stay pending until the platform owner approves them. / حساب‌های تازه تا تأیید مالک پلتفرم در انتظار می‌مانند.</Text><Action label="Create account / ایجاد حساب" disabled={busy || !displayName.trim() || !email || !password || !requestedRole} onPress={signUp} /></> : <Action label="Sign in" disabled={busy || !email || !password} onPress={signIn} />}
            </>}
          </>}
        </>}
        {busy && <ActivityIndicator color={palette.accent} accessibilityLabel="Loading" />}
      </ScrollView>
      <View style={styles.tabs}>{[["⌕", "Discover"], ["▤", "Orders"], ["◎", "Account"]].map(([icon, screen]) => (
        <Pressable key={screen} style={[styles.tab, tab === screen && styles.active]} accessibilityRole="tab"
          accessibilityState={{ selected: tab === screen }} onPress={() => { setError(""); setTab(screen); }}>
          <Text style={[styles.tabIcon, tab === screen && styles.selected]}>{icon}</Text>
          <Text style={tab === screen ? styles.selected : styles.muted}>{screen}</Text>
        </Pressable>
      ))}</View>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><CafeHub /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: palette.cream },
  content: { padding: 18, gap: 12 },
  heading: { color: palette.espresso, fontSize: 36, fontFamily: "serif", fontWeight: "700" },
  title: { color: palette.espresso, fontSize: 23, fontFamily: "serif", fontWeight: "700" },
  itemName: { color: palette.espresso, fontSize: 16, fontWeight: "700" },
  muted: { color: palette.muted },
  eyebrow: { color: palette.accent, fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  input: { backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1, borderRadius: 13, padding: 13, color: palette.espresso },
  button: { minHeight: 44, paddingHorizontal: 13, justifyContent: "center", alignItems: "center", backgroundColor: palette.espresso, borderRadius: 12, borderWidth: 1, borderColor: palette.espresso },
  outline: { backgroundColor: palette.chip, borderColor: palette.line },
  buttonText: { color: palette.paper, fontWeight: "700" },
  outlineText: { color: palette.espresso, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  card: { backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  cardBody: { padding: 14, gap: 8 },
  cover: { height: 150, backgroundColor: "#78401f", justifyContent: "center", alignItems: "center", borderRadius: 14 },
  coverIcon: { fontSize: 52 },
  chip: { color: palette.espresso, backgroundColor: palette.chip, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  item: { gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderColor: palette.line },
  notice: { color: palette.accent, backgroundColor: palette.chip, padding: 13, borderRadius: 10 },
  tabs: { backgroundColor: palette.paper, flexDirection: "row", borderTopWidth: 1, borderColor: palette.line },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, minHeight: 54 },
  tabIcon: { fontSize: 21, color: palette.muted },
  active: { backgroundColor: palette.cream },
  selected: { color: palette.accent, fontWeight: "700" },
});
