import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  Download,
  FileText,
  HardDrive,
  LifeBuoy,
  Package,
  PackagePlus,
  Power,
  RefreshCcw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  Usb,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";

// @ts-ignore
import {
  DetectDevices,
  DetectUsbDevices,
  GetDiagnostics,
  RebootADB,
  ListPackages,
  DebloatPackage,
  RestorePackage,
  InstallWindowsDriver,
  ExportReportHTML,
  InstallAPK,
  BackupMedia,
  FastbootFlash,
  FastbootUpdate,
  PickFile,
  PickDirectory,
  GetDeviceIp,
  EnableTcpip,
  WirelessPair,
  WirelessConnect,
  WirelessDisconnect,
  DiscoverWireless,
  RawAdbDevices,
} from "../wailsjs/go/main/App";

type Tab = "device" | "wireless" | "drivers" | "apps" | "flash" | "report";

function sizeToMB(s?: string): number {
  if (!s) return 0;
  const m = s.match(/([\d.]+)\s*(GB|MB|KB)?/i);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  const u = (m[2] || "MB").toUpperCase();
  if (u === "GB") return v * 1024;
  if (u === "KB") return v / 1024;
  return v;
}

function fmtMB(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${Math.round(mb)} MB`;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("device");
  const [devices, setDevices] = useState<any[]>([]);
  const [usbDevices, setUsbDevices] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [diag, setDiag] = useState<any | null>(null);
  const [packages, setPackages] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [partition, setPartition] = useState("boot");
  const [message, setMessage] = useState("");
  const [pairAddress, setPairAddress] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [connectAddress, setConnectAddress] = useState("");
  const [wirelessServices, setWirelessServices] = useState<any[]>([]);
  const [rawAdb, setRawAdb] = useState("");

  async function refresh() {
    try {
      setMessage("Scanning devices...");
      const d = await DetectDevices();
      const u = await DetectUsbDevices();
      const deviceList = Array.isArray(d) ? d : [];
      setDevices(deviceList);
      setUsbDevices(Array.isArray(u) ? u : []);
      if (deviceList.length > 0 && !selected) setSelected(deviceList[0]);
      setMessage("Device scan complete");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function pollDevices() {
    try {
      const d = await DetectDevices();
      const list = Array.isArray(d) ? d : [];
      setDevices(list);
      setSelected((prev: any) => {
        if (prev && list.some((x: any) => x.serial === prev.serial)) return prev;
        return list[0] ?? null;
      });
    } catch {
      // poll errors ignore
    }
  }

  async function runDiagnostics() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      setMessage("Reading device info...");
      const result = await GetDiagnostics(selected.serial);
      setDiag(result);
      setMessage("Diagnostics complete");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function reboot(target: string) {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      setMessage(`Sending reboot command: ${target}`);
      await RebootADB(selected.serial, target);
      setMessage(`Reboot command sent: ${target}`);
      setTimeout(refresh, 3000);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function loadPackages() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      setMessage("Loading system packages...");
      const result = await ListPackages(selected.serial);
      setPackages(Array.isArray(result) ? result : []);
      setMessage("Packages loaded");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function debloat(pkg: string) {
    if (!selected?.serial) return;
    try {
      if (!window.confirm(`Disable ${pkg} for the current user?`)) return;
      setMessage(`Disabling ${pkg}...`);
      await DebloatPackage(selected.serial, pkg);
      setMessage(`Disabled ${pkg}`);
      await loadPackages();
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function restore(pkg: string) {
    if (!selected?.serial) return;
    try {
      setMessage(`Restoring ${pkg}...`);
      await RestorePackage(selected.serial, pkg);
      setMessage(`Restored ${pkg}`);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function pickApk() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      const file = await PickFile("Select APK", "*.apk");
      if (!file) return;
      setMessage(`Installing ${file}...`);
      const out = await InstallAPK(selected.serial, file);
      setMessage(String(out).trim() || "APK installed");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function backupMedia() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      const dir = await PickDirectory("Choose backup folder");
      if (!dir) return;
      setMessage("Backing up /sdcard ... this can take a while");
      const out = await BackupMedia(selected.serial, dir);
      setMessage(String(out).trim() || "Backup complete");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function pickDriver() {
    try {
      const file = await PickFile("Select driver", "*.inf");
      if (!file) return;
      setMessage("Installing driver...");
      const out = await InstallWindowsDriver(file);
      setMessage(String(out).trim() || "Driver installed");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function flashImage() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      const file = await PickFile("Select partition image", "*.img;*.elf;*.mbn");
      if (!file) return;
      if (!window.confirm(`Flash "${partition}" partition? Wrong firmware can brick the device.`)) return;
      setMessage(`Flashing ${partition}...`);
      const out = await FastbootFlash(selected.serial, partition, file);
      setMessage(String(out).trim() || "Flash complete");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function flashUpdate() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }
    try {
      const file = await PickFile("Select update zip", "*.zip");
      if (!file) return;
      if (!window.confirm("Flash this update zip? Wrong firmware can brick the device.")) return;
      setMessage("Flashing update zip...");
      const out = await FastbootUpdate(selected.serial, file);
      setMessage(String(out).trim() || "Update complete");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function exportReport() {
    if (!diag) {
      setMessage("Run diagnostics first");
      return;
    }
    try {
      setMessage("Exporting report...");
      const path = await ExportReportHTML(diag, "");
      setMessage(`Report saved: ${path}`);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function pairDevice() {
    try {
      setMessage("Pairing with device...");
      const out = await WirelessPair(pairAddress.trim(), pairCode.trim());
      setMessage(String(out).trim() || "Pairing done");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function connectWireless(addr: string) {
    const target = addr || connectAddress.trim();
    if (!target) {
      setMessage("Enter address first");
      return;
    }
    try {
      setMessage(`Connecting to ${target}...`);
      const out = await WirelessConnect(target);
      setMessage(String(out).trim());
      setTimeout(refresh, 1500);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function discover() {
    try {
      setMessage("Scanning network for wireless debugging...");
      const list = await DiscoverWireless();
      const safe = Array.isArray(list) ? list : [];
      setWirelessServices(safe);
      setMessage(`Found ${safe.length} wireless service(s)`);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function switchToWifi() {
    if (!selected?.serial || selected.serial.includes(":")) {
      setMessage("Select a USB-connected device first");
      return;
    }
    try {
      setMessage("Reading device Wi-Fi IP...");
      const ip = await GetDeviceIp(selected.serial);
      setMessage("Enabling TCP/IP mode...");
      await EnableTcpip(selected.serial, "5555");
      await new Promise((r) => setTimeout(r, 2000));
      setMessage(`Connecting to ${ip}:5555 ...`);
      const out = await WirelessConnect(`${ip}:5555`);
      setMessage(String(out).trim());
      setTimeout(refresh, 1500);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function disconnectWireless(addr: string) {
    try {
      const out = await WirelessDisconnect(addr);
      setMessage(String(out).trim() || "Disconnected");
      setTimeout(refresh, 1000);
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function loadRaw() {
    try {
      const out = await RawAdbDevices();
      setRawAdb(String(out));
    } catch (e: any) {
      setRawAdb(String(e));
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const t = setInterval(pollDevices, 3000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (selected && selected.mode === "adb" && selected.state === "device") {
      runDiagnostics();
    }
  }, [selected?.serial]);

  const specialPorts = usbDevices.filter(
    (u) =>
      u.detected_mode &&
      (u.detected_mode.includes("Qualcomm") || u.detected_mode.includes("MediaTek"))
  );

  const wirelessDevices = devices.filter((d) => d.serial.includes(":"));

  const totalMB = sizeToMB(diag?.storage_total);
  const freeMB = sizeToMB(diag?.storage_free);
  const usedMB = Math.max(0, totalMB - freeMB);
  const storagePct = totalMB > 0 ? (usedMB / totalMB) * 100 : 0;
  const batteryPct = parseInt(diag?.battery_level || "0", 10) || 0;

  const infoPairs: [string, string][] = diag
    ? [
        ["Model", diag.model],
        ["Mode", selected?.mode ?? ""],
        ["Brand", diag.brand],
        ["State", selected?.state ?? ""],
        ["Manufacturer", diag.manufacturer],
        ["Serial", selected?.serial ?? ""],
        ["Android", diag.android_version],
        ["SDK", diag.sdk],
        ["Chipset", diag.chipset],
        ["Security Patch", diag.security_patch],
        ["Battery", diag.battery_level],
        ["Health", diag.battery_health],
        ["Status", diag.battery_status],
        ["Temperature", diag.battery_temperature],
        ["Charge Cycles", diag.battery_cycle_count],
        ["Storage Total", diag.storage_total],
        ["Storage Free", diag.storage_free],
        ["Report Time", (diag.generated_at || "").replace("T", " ").slice(0, 16)],
      ]
    : [];

  const filteredPackages = packages.filter((p) => p.toLowerCase().includes(query.toLowerCase()));

  const now = new Date();
  const clockTime = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const clockDate = now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: "device", label: "Device", icon: Smartphone },
    { id: "wireless", label: "Wireless", icon: Wifi },
    { id: "drivers", label: "Drivers", icon: Usb },
    { id: "apps", label: "Apps", icon: Package },
    { id: "flash", label: "Flash", icon: Zap },
    { id: "report", label: "Report", icon: FileText },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100">
      {/* Top header */}
      <header className="bg-gradient-to-r from-red-700 via-red-600 to-rose-600 text-white shadow-md">
        <div className="flex items-center gap-8 px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white p-2 text-red-600 shadow">
              <Wrench size={20} />
            </div>
            <div>
              <div className="text-lg font-bold leading-tight">DroidFix</div>
              <div className="text-[11px] text-red-100">Android Repair Toolkit</div>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center gap-1 rounded-2xl px-4 py-1.5 transition ${
                    active ? "bg-white/20" : "hover:bg-white/10"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                      active ? "bg-white text-red-600" : "bg-white/15 text-white"
                    }`}
                  >
                    <Icon size={17} />
                  </span>
                  <span className="text-[11px] font-medium">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1.5">
              {devices.length} device(s)
            </span>
            <button
              onClick={refresh}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-semibold text-red-600 transition hover:bg-red-50"
            >
              <RefreshCcw size={14} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar */}
        <aside className="w-60 shrink-0 overflow-auto border-r border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Smartphone size={14} /> Devices
          </div>
          <div className="space-y-2">
            {devices.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                No device detected
              </div>
            )}
            {devices.map((d, i) => (
              <button
                key={`${d.serial}-${i}`}
                onClick={() => setSelected(d)}
                className={`w-full rounded-2xl border p-3 text-left transition ${
                  selected?.serial === d.serial
                    ? "border-red-400 bg-red-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="truncate text-sm font-semibold text-slate-800">
                  {d.model || d.product || "Unknown"}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500">{d.serial}</div>
                <div className="mt-2 flex gap-1.5">
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                    {d.mode}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {d.state}
                  </span>
                  {d.serial.includes(":") && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-medium text-sky-700">
                      Wi-Fi
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="mb-3 mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Zap size={14} /> Special Ports
          </div>
          <div className="space-y-2">
            {specialPorts.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-[11px] text-slate-500">
                No EDL / MTK port detected
              </div>
            )}
            {specialPorts.map((u, i) => (
              <div key={i} className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <div className="text-xs font-semibold text-amber-800">{u.detected_mode}</div>
                <div className="mt-0.5 truncate text-[10px] text-amber-600">{u.friendly_name}</div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main area */}
        <main className="flex-1 overflow-auto p-6">
          {tab === "device" && (
            <div className="space-y-5">
              <div className="flex flex-col gap-5 xl:flex-row">
                {/* Phone mockup */}
                <div className="flex w-72 shrink-0 flex-col items-center rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="rounded-[34px] bg-slate-900 p-2 shadow-xl">
                    <div className="relative flex h-[340px] w-[172px] flex-col items-center overflow-hidden rounded-[26px] bg-gradient-to-br from-red-500 via-rose-600 to-red-900">
                      <div className="mt-2 h-4 w-16 rounded-full bg-slate-900" />
                      <div className="mt-10 text-3xl font-light text-white">{clockTime}</div>
                      <div className="mt-1 text-xs text-red-100">{clockDate}</div>
                      <div className="mb-6 mt-auto">
                        <span className="rounded-full bg-white/20 px-3 py-1 text-[10px] font-medium text-white backdrop-blur">
                          {selected
                            ? diag?.android_version
                              ? `Android ${diag.android_version}`
                              : selected.mode.toUpperCase()
                            : "No device"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 text-sm font-semibold text-slate-800">
                    {selected?.model || selected?.product || "No device connected"}
                  </div>
                  <div className="mt-1 text-center text-[11px] text-slate-500">
                    {selected
                      ? `${selected.mode.toUpperCase()} • ${selected.serial}`
                      : "Connect a phone and press Refresh"}
                  </div>
                </div>

                {/* Info grid */}
                <div className="flex-1 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                      <Cpu size={17} className="text-red-600" /> Device Information
                    </h2>
                    <div className="flex gap-2">
                      <button
                        onClick={runDiagnostics}
                        className="flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
                      >
                        <Activity size={14} /> Run Diagnostics
                      </button>
                      <button
                        onClick={exportReport}
                        className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                      >
                        <FileText size={14} /> Report
                      </button>
                    </div>
                  </div>

                  {!diag ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                      {selected ? "Reading device info..." : "Connect a device to see details"}
                    </div>
                  ) : (
                    <>
                      <InfoRows pairs={infoPairs} />
                      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <UsageBar
                          title="Storage"
                          detail={`${fmtMB(usedMB)} / ${fmtMB(totalMB)}`}
                          pct={storagePct}
                          barClass="from-red-500 to-rose-600"
                          legend={[
                            ["Used", "bg-red-500"],
                            ["Free", "bg-slate-200"],
                          ]}
                        />
                        <UsageBar
                          title="Battery"
                          detail={`${batteryPct}%`}
                          pct={batteryPct}
                          barClass="from-emerald-400 to-emerald-600"
                          legend={[
                            ["Charge", "bg-emerald-500"],
                            ["Empty", "bg-slate-200"],
                          ]}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Action tiles */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="grid grid-cols-3 gap-4 sm:grid-cols-5 xl:grid-cols-9">
                  <ActionTile icon={<Power size={20} />} label="System" color="bg-red-500 shadow-red-200" onClick={() => reboot("system")} />
                  <ActionTile icon={<LifeBuoy size={20} />} label="Recovery" color="bg-rose-500 shadow-rose-200" onClick={() => reboot("recovery")} />
                  <ActionTile icon={<Terminal size={20} />} label="Bootloader" color="bg-orange-500 shadow-orange-200" onClick={() => reboot("bootloader")} />
                  <ActionTile icon={<Zap size={20} />} label="EDL" color="bg-amber-500 shadow-amber-200" onClick={() => reboot("edl")} />
                  <ActionTile icon={<Download size={20} />} label="Sideload" color="bg-red-600 shadow-red-200" onClick={() => reboot("sideload")} />
                  <ActionTile icon={<HardDrive size={20} />} label="Backup" color="bg-emerald-500 shadow-emerald-200" onClick={backupMedia} />
                  <ActionTile icon={<Trash2 size={20} />} label="Debloat" color="bg-rose-600 shadow-rose-200" onClick={() => setTab("apps")} />
                  <ActionTile icon={<PackagePlus size={20} />} label="Install APK" color="bg-orange-600 shadow-orange-200" onClick={pickApk} />
                  <ActionTile icon={<FileText size={20} />} label="Report" color="bg-red-700 shadow-red-200" onClick={exportReport} />
                </div>
              </div>
            </div>
          )}

          {tab === "wireless" && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                    <Wifi size={17} className="text-red-600" /> Pair Device (Android 11+)
                  </h2>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Phone par Developer options → Wireless debugging ON karein, phir
                    "Pair device with pairing code" kholein. Phone aur PC same Wi-Fi par hone chahiye.
                  </p>
                  <div className="mt-4 space-y-3">
                    <input
                      value={pairAddress}
                      onChange={(e) => setPairAddress(e.target.value)}
                      placeholder="Pairing address, e.g. 192.168.1.5:37871"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-red-500"
                    />
                    <input
                      value={pairCode}
                      onChange={(e) => setPairCode(e.target.value)}
                      placeholder="6-digit pairing code"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-red-500"
                    />
                    <button
                      onClick={pairDevice}
                      className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                    >
                      <Wifi size={15} /> Pair Device
                    </button>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-semibold text-slate-800">Connect</h2>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Pairing ke baad phone ki Wireless debugging screen par jo IP:port likha hai
                    wo yahan dalen (pairing port nahi). Ya neeche Scan se khud dhoondein.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={connectAddress}
                      onChange={(e) => setConnectAddress(e.target.value)}
                      placeholder="192.168.1.5:41234"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-red-500"
                    />
                    <button
                      onClick={() => connectWireless("")}
                      className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                    >
                      Connect
                    </button>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={discover}
                      className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      Scan network (mDNS)
                    </button>
                    <button
                      onClick={() => disconnectWireless("")}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                    >
                      Disconnect all
                    </button>
                  </div>

                  {wirelessServices.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {wirelessServices.map((s, i) => (
                        <div key={i} className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-2.5">
                          <div>
                            <div className="text-sm font-medium text-slate-800">{s.address}</div>
                            <div className="text-[11px] text-slate-500">{s.name}</div>
                          </div>
                          <button
                            onClick={() => connectWireless(s.address)}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                          >
                            Connect
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                    <Usb size={17} className="text-red-600" /> Switch USB device to Wi-Fi
                  </h2>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Phone ko ek dafa USB se connect karein, phir ye button dabayen. Tool khud IP
                    parh kar TCP/IP mode on karega aur Wi-Fi par connect kar dega. Uske baad cable
                    nikal sakte hain. Har Android version par chalta hai.
                  </p>
                  <button
                    onClick={switchToWifi}
                    className="mt-4 flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                  >
                    <Usb size={15} /> Enable TCP/IP & Connect
                  </button>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-semibold text-slate-800">Wireless sessions</h2>
                  <div className="mt-3 space-y-2">
                    {wirelessDevices.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                        No wireless session right now
                      </div>
                    )}
                    {wirelessDevices.map((d, i) => (
                      <div key={i} className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-800">{d.model || d.serial}</div>
                          <div className="text-[11px] text-slate-500">{d.serial}</div>
                        </div>
                        <button
                          onClick={() => disconnectWireless(d.serial)}
                          className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          Disconnect
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-800">ADB raw output</h2>
                    <button
                      onClick={loadRaw}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      Read now
                    </button>
                  </div>
                  <pre className="max-h-48 overflow-auto rounded-2xl bg-slate-900 p-4 text-[11px] leading-5 text-emerald-300">
                    {rawAdb || "Press Read now to see exactly what adb detects."}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {tab === "drivers" && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                    <Usb size={17} className="text-red-600" /> Windows USB Devices
                  </h2>
                  <button
                    onClick={refresh}
                    className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <RefreshCcw size={13} /> Rescan
                  </button>
                </div>
                {usbDevices.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                    No USB devices detected
                  </div>
                ) : (
                  <div className="max-h-[520px] space-y-3 overflow-auto pr-1">
                    {usbDevices.map((item, index) => (
                      <div key={`${item.instance_id}-${index}`} className="rounded-2xl border border-slate-200 p-4">
                        <div className="text-sm font-semibold text-slate-800">
                          {item.friendly_name || "Unknown USB device"}
                        </div>
                        <div className="mt-1 break-all text-xs text-slate-500">{item.instance_id}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                            {item.status || "Unknown"}
                          </span>
                          {item.detected_mode && (
                            <span className="rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-medium text-red-700">
                              {item.detected_mode}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-2 text-base font-semibold text-slate-800">Install Driver</h2>
                  <p className="mb-4 text-sm text-slate-500">
                    Choose a vendor .inf package (Google USB Driver, MTK VCOM, Qualcomm QDLoader etc).
                  </p>
                  <button
                    onClick={pickDriver}
                    className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                  >
                    <Download size={15} /> Choose .inf & Install
                  </button>
                  <div className="mt-4 flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-800">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    Driver installation may require Administrator rights.
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-800">
                    <ShieldCheck size={17} className="text-red-600" /> Detected Special Modes
                  </h2>
                  {specialPorts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                      No Qualcomm 9008 or MediaTek port right now
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {specialPorts.map((u, i) => (
                        <div key={i} className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                          {u.detected_mode} — {u.friendly_name}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "apps" && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                  <Package size={17} className="text-red-600" /> System Packages
                </h2>
                <div className="relative ml-auto">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search package"
                    className="w-56 rounded-xl border border-slate-300 py-2 pl-8 pr-3 text-sm outline-none focus:border-red-500"
                  />
                </div>
                <button
                  onClick={loadPackages}
                  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
                >
                  Load Packages
                </button>
              </div>

              {filteredPackages.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                  No packages loaded. Select a device and click Load Packages.
                </div>
              ) : (
                <div className="max-h-[560px] space-y-2 overflow-auto pr-1">
                  {filteredPackages.map((pkg) => (
                    <div key={pkg} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 px-4 py-3">
                      <div className="break-all text-sm text-slate-800">{pkg}</div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => restore(pkg)}
                          className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <RotateCcw size={13} /> Restore
                        </button>
                        <button
                          onClick={() => debloat(pkg)}
                          className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          <Trash2 size={13} /> Disable
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "flash" && (
            <div className="space-y-5">
              <div className="flex gap-3 rounded-3xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <p>
                  Flashing is advanced work. Verify firmware model and checksum before flashing.
                  MediaTek devices usually need SP Flash Tool with a scatter file, and Qualcomm EDL
                  devices need a signed firehose programmer. Wrong files can permanently brick the phone.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                  <Zap size={17} className="text-red-600" /> Fastboot Flashing
                </h2>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <select
                    value={partition}
                    onChange={(e) => setPartition(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500"
                  >
                    {["boot", "recovery", "system", "vendor", "vbmeta", "dtbo", "bootloader", "radio"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={flashImage}
                    className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                  >
                    <Zap size={15} /> Flash Partition Image
                  </button>
                  <button
                    onClick={flashUpdate}
                    className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <Download size={15} /> Flash Update Zip
                  </button>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Device must be in fastboot/bootloader mode. Use the Bootloader tile on the Device tab first.
                </p>
              </div>
            </div>
          )}

          {tab === "report" && (
            <div className="space-y-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                  <ShieldCheck size={17} className="text-red-600" /> Customer Service Report
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Run diagnostics on the Device tab, then export a clean HTML report for the customer.
                </p>
                <button
                  onClick={exportReport}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                >
                  <FileText size={15} /> Export HTML Report
                </button>
              </div>

              {diag && (
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-3 text-sm font-semibold text-slate-700">Preview</h3>
                  <InfoRows pairs={infoPairs} />
                  {diag.warnings?.length > 0 && (
                    <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-xs text-amber-800">
                      <div className="mb-1 font-semibold">Warnings</div>
                      <ul className="list-disc pl-4">
                        {diag.warnings.map((w: string, i: number) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Bottom status bar */}
      <footer className="flex h-9 shrink-0 items-center justify-between bg-red-800 px-4 text-[11px] text-red-100">
        <span className="truncate">{message || "Ready"}</span>
        <span>DroidFix v1.2 • {devices.length} device(s)</span>
      </footer>
    </div>
  );
}

function InfoRows({ pairs }: { pairs: [string, string][] }) {
  return (
    <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
      {pairs.map(([k, v], i) => (
        <div key={i} className="flex items-center justify-between gap-4 border-b border-slate-100 py-2">
          <span className="text-xs text-slate-500">{k}</span>
          <span className="max-w-[65%] truncate text-sm font-medium text-slate-800">{v || "—"}</span>
        </div>
      ))}
    </div>
  );
}

function UsageBar({
  title,
  detail,
  pct,
  barClass,
  legend,
}: {
  title: string;
  detail: string;
  pct: number;
  barClass: string;
  legend: [string, string][];
}) {
  const width = Math.min(100, Math.max(0, pct));
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">{title}</span>
        <span className="text-slate-500">{detail}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${barClass}`}
          style={{ width: `${width}%` }}
        />
      </div>
      <div className="mt-1.5 flex gap-3">
        {legend.map(([label, color]) => (
          <span key={label} className="flex items-center gap-1 text-[10px] text-slate-500">
            <span className={`h-2 w-2 rounded-sm ${color}`} /> {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ActionTile({
  icon,
  label,
  color,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2">
      <span
        className={`rounded-2xl p-3.5 text-white shadow-lg transition group-hover:-translate-y-0.5 group-hover:scale-105 ${color}`}
      >
        {icon}
      </span>
      <span className="text-[11px] font-medium text-slate-600">{label}</span>
    </button>
  );
}