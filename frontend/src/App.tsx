import { useEffect, useState } from "react";
import {
  BatteryCharging,
  Cpu,
  FileText,
  HardDrive,
  Package,
  Power,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Usb,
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
  InstallWindowsDriver,
  ExportReportHTML,
} from "../wailsjs/go/main/App";

type Tab =
  | "dashboard"
  | "drivers"
  | "modes"
  | "apps"
  | "flash"
  | "report";

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [devices, setDevices] = useState<any[]>([]);
  const [usbDevices, setUsbDevices] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [diag, setDiag] = useState<any | null>(null);
  const [packages, setPackages] = useState<string[]>([]);
  const [driverPath, setDriverPath] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    try {
      setMessage("Refreshing devices...");
      const d = await DetectDevices();
      const u = await DetectUsbDevices();

      const deviceList = Array.isArray(d) ? d : [];
      const usbList = Array.isArray(u) ? u : [];

      setDevices(deviceList);
      setUsbDevices(usbList);

      if (deviceList.length > 0 && !selected) {
        setSelected(deviceList[0]);
      }

      setMessage("Device list updated");
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function runDiagnostics() {
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }

    try {
      setMessage("Running diagnostics...");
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
    if (!selected?.serial) {
      setMessage("Select a device first");
      return;
    }

    try {
      setMessage(`Disabling ${pkg}...`);
      await DebloatPackage(selected.serial, pkg);
      setMessage(`Disabled ${pkg}`);
      await loadPackages();
    } catch (e: any) {
      setMessage(String(e));
    }
  }

  async function installDriver() {
    if (!driverPath.trim()) {
      setMessage("Enter .inf driver path");
      return;
    }

    try {
      setMessage("Installing driver...");
      const out = await InstallWindowsDriver(driverPath.trim());
      setMessage(String(out));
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

  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: Smartphone, color: "bg-indigo-100 text-indigo-600" },
    { id: "drivers", label: "Drivers & Ports", icon: Usb, color: "bg-emerald-100 text-emerald-600" },
    { id: "modes", label: "Mode Switch", icon: Power, color: "bg-amber-100 text-amber-600" },
    { id: "apps", label: "Debloat / Apps", icon: Package, color: "bg-fuchsia-100 text-fuchsia-600" },
    { id: "flash", label: "Flash", icon: Zap, color: "bg-rose-100 text-rose-600" },
    { id: "report", label: "Report", icon: FileText, color: "bg-sky-100 text-sky-600" },
  ];

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-72 border-r border-slate-200 bg-white p-5">
        <div className="mb-8 flex items-center gap-3">
          <div className="rounded-2xl bg-indigo-600 p-3 text-white shadow-lg shadow-indigo-200">
            <Wrench size={22} />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">DroidFix</div>
            <div className="text-xs text-slate-500">Android Repair Toolkit</div>
          </div>
        </div>

        <nav className="space-y-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span className={`rounded-xl p-2 ${active ? "bg-white/10" : item.color}`}>
                  <Icon size={18} />
                </span>
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <ShieldCheck size={16} className="text-emerald-600" />
            Safety Notice
          </div>
          <p className="text-xs leading-5 text-slate-500">
            Flashing and debloating can damage software if used incorrectly.
            Always verify firmware and take customer consent.
          </p>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight capitalize">
              {tabs.find((t) => t.id === tab)?.label}
            </h1>
            <p className="text-sm text-slate-500">
              Detect, diagnose, switch modes, debloat and generate service reports.
            </p>
          </div>

          <button
            onClick={refresh}
            className="flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            <RefreshCcw size={16} />
            Refresh
          </button>
        </div>

        {message && (
          <div className="mb-6 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
            {message}
          </div>
        )}

        {tab === "dashboard" && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Connected Devices</h2>
                <Smartphone size={18} className="text-indigo-500" />
              </div>

              {devices.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                  No ADB/Fastboot device detected. Connect phone and refresh.
                </div>
              )}

              <div className="space-y-3">
                {devices.map((device, index) => (
                  <button
                    key={`${device.serial}-${index}`}
                    onClick={() => setSelected(device)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      selected?.serial === device.serial
                        ? "border-indigo-500 bg-indigo-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="text-sm font-semibold">
                      {device.model || device.product || "Unknown device"}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Serial: {device.serial}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium uppercase text-white">
                        {device.mode}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                        {device.state}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-amber-700">
                      {device.driver_hint}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Diagnostics</h2>
                <button
                  onClick={runDiagnostics}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  Run Diagnostics
                </button>
              </div>

              {!diag && (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                  Select a device and run diagnostics to see model, battery,
                  storage and Android details.
                </div>
              )}

              {diag && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <InfoCard
                    icon={<Smartphone size={18} />}
                    label="Model"
                    value={diag.model || "-"}
                    color="bg-indigo-100 text-indigo-600"
                  />
                  <InfoCard
                    icon={<Cpu size={18} />}
                    label="Chipset / Platform"
                    value={diag.chipset || "-"}
                    color="bg-violet-100 text-violet-600"
                  />
                  <InfoCard
                    icon={<Smartphone size={18} />}
                    label="Android"
                    value={diag.android_version || "-"}
                    color="bg-emerald-100 text-emerald-600"
                  />
                  <InfoCard
                    icon={<BatteryCharging size={18} />}
                    label="Battery"
                    value={diag.battery_level || "-"}
                    color="bg-lime-100 text-lime-600"
                  />
                  <InfoCard
                    icon={<ShieldCheck size={18} />}
                    label="Battery Health"
                    value={diag.battery_health || "-"}
                    color="bg-teal-100 text-teal-600"
                  />
                  <InfoCard
                    icon={<HardDrive size={18} />}
                    label="Storage Free"
                    value={diag.storage_free || "-"}
                    color="bg-sky-100 text-sky-600"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "drivers" && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-semibold">Windows USB Devices</h2>

              {usbDevices.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                  No USB devices detected.
                </div>
              )}

              <div className="max-h-[520px] space-y-3 overflow-auto pr-1">
                {usbDevices.map((item, index) => (
                  <div
                    key={`${item.instance_id}-${index}`}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="text-sm font-semibold">
                      {item.friendly_name || "Unknown USB device"}
                    </div>
                    <div className="mt-1 break-all text-xs text-slate-500">
                      {item.instance_id}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        {item.status || "Unknown"}
                      </span>
                      {item.detected_mode && (
                        <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                          {item.detected_mode}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-semibold">Install Driver</h2>

              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-600">
                    Driver .inf path
                  </label>
                  <input
                    value={driverPath}
                    onChange={(e) => setDriverPath(e.target.value)}
                    placeholder="C:\\drivers\\android_winusb.inf"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  onClick={installDriver}
                  className="rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  Install Driver
                </button>

                <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
                  Driver installation may require Administrator rights. Use Google
                  USB Driver or vendor-specific driver packs.
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "modes" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">
              Reboot Selected Device
            </h2>

            {!selected && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                No device selected.
              </div>
            )}

            {selected && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <ModeButton
                  label="System"
                  description="Normal reboot"
                  color="bg-emerald-100 text-emerald-600"
                  onClick={() => reboot("system")}
                />
                <ModeButton
                  label="Recovery"
                  description="Boot into recovery"
                  color="bg-sky-100 text-sky-600"
                  onClick={() => reboot("recovery")}
                />
                <ModeButton
                  label="Bootloader"
                  description="Fastboot mode"
                  color="bg-violet-100 text-violet-600"
                  onClick={() => reboot("bootloader")}
                />
                <ModeButton
                  label="EDL"
                  description="Qualcomm emergency download"
                  color="bg-rose-100 text-rose-600"
                  onClick={() => reboot("edl")}
                />
                <ModeButton
                  label="Sideload"
                  description="ADB sideload mode"
                  color="bg-amber-100 text-amber-600"
                  onClick={() => reboot("sideload")}
                />
              </div>
            )}
          </div>
        )}

        {tab === "apps" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">System Packages</h2>
              <button
                onClick={loadPackages}
                className="rounded-xl bg-fuchsia-600 px-4 py-2 text-sm font-medium text-white hover:bg-fuchsia-500"
              >
                Load Packages
              </button>
            </div>

            {packages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                No packages loaded. Select device and click Load Packages.
              </div>
            ) : (
              <div className="max-h-[560px] space-y-2 overflow-auto pr-1">
                {packages.map((pkg) => (
                  <div
                    key={pkg}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 px-4 py-3"
                  >
                    <div className="break-all text-sm">{pkg}</div>
                    <button
                      onClick={() => debloat(pkg)}
                      className="flex shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-medium text-white hover:bg-rose-500"
                    >
                      <Trash2 size={14} />
                      Disable
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "flash" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">Fastboot Flashing</h2>

            <div className="rounded-2xl bg-rose-50 p-5 text-sm leading-6 text-rose-800">
              Flashing is advanced work. Use correct firmware partitions.
              For MediaTek devices, SP Flash Tool/scatter workflow is usually
              required. For Qualcomm EDL, QFIL/firehose/vendor programmer may be
              required. This section should be expanded carefully before shop use.
            </div>
          </div>
        )}

        {tab === "report" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">Service Report</h2>

            <button
              onClick={exportReport}
              className="rounded-2xl bg-sky-600 px-5 py-3 text-sm font-medium text-white hover:bg-sky-500"
            >
              Export HTML Report
            </button>

            <p className="mt-4 text-sm text-slate-500">
              Run diagnostics first, then export a customer-facing HTML report.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

function InfoCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className={`rounded-xl p-2 ${color}`}>{icon}</span>
        <span className="text-sm text-slate-500">{label}</span>
      </div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}

function ModeButton({
  label,
  description,
  color,
  onClick,
}: {
  label: string;
  description: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-3xl border border-slate-200 p-5 text-left transition hover:border-slate-300 hover:shadow-sm"
    >
      <span className={`inline-flex rounded-2xl p-3 ${color}`}>
        <Power size={20} />
      </span>
      <div className="mt-4 text-base font-semibold">{label}</div>
      <div className="mt-1 text-sm text-slate-500">{description}</div>
    </button>
  );
}