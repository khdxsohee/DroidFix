package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

var packageRegex = regexp.MustCompile(`^[A-Za-z0-9._]+$`)

type App struct {
	ctx          context.Context
	adbPath      string
	fastbootPath string
	pnputilPath  string
}

func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.adbPath = findExecutable("adb")
	a.fastbootPath = findExecutable("fastboot")
	a.pnputilPath = findExecutable("pnputil")
}

func findExecutable(name string) string {
	suffix := ""
	if runtime.GOOS == "windows" {
		suffix = ".exe"
	}

	local := filepath.Join("bin", name+suffix)
	if abs, err := filepath.Abs(local); err == nil {
		if _, err := os.Stat(abs); err == nil {
			return abs
		}
	}

	if p, err := exec.LookPath(name); err == nil {
		return p
	}

	return name
}

func (a *App) run(timeout time.Duration, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, name, args...)

	var combined strings.Builder
	cmd.Stdout = &combined
	cmd.Stderr = &combined

	err := cmd.Run()

	if ctx.Err() == context.DeadlineExceeded {
		return combined.String(), errors.New("command timed out")
	}

	if err != nil {
		return combined.String(), fmt.Errorf("%s: %s", err, strings.TrimSpace(combined.String()))
	}

	return combined.String(), nil
}

func (a *App) shell(serial string, args ...string) string {
	cmdArgs := append([]string{"-s", serial, "shell"}, args...)
	out, err := a.run(8*time.Second, a.adbPath, cmdArgs...)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(out)
}

// -----------------------------
// Device detection
// -----------------------------

type Device struct {
	Serial      string `json:"serial"`
	State       string `json:"state"`
	Mode        string `json:"mode"`
	Model       string `json:"model"`
	Product     string `json:"product"`
	Device      string `json:"device"`
	TransportID string `json:"transport_id"`
	USB         string `json:"usb"`
	DriverHint  string `json:"driver_hint"`
	Raw         string `json:"raw"`
}

func (a *App) DetectDevices() ([]Device, error) {
	devices := []Device{}

	if out, err := a.run(8*time.Second, a.adbPath, "devices", "-l"); err == nil {
		devices = append(devices, parseAdbDevices(out)...)
	}

	if out, err := a.run(8*time.Second, a.fastbootPath, "devices"); err == nil {
		devices = append(devices, parseFastbootDevices(out)...)
	}

	for i := range devices {
		a.enrichDevice(&devices[i])
	}

	return devices, nil
}

func (a *App) RawAdbDevices() (string, error) {
	return a.run(8*time.Second, a.adbPath, "devices", "-l")
}

func parseAdbDevices(out string) []Device {
	result := []Device{}

	lines := strings.Split(out, "\n")
	for _, raw := range lines {
		line := strings.TrimSpace(raw)

		if line == "" {
			continue
		}

		if strings.HasPrefix(line, "List of devices") {
			continue
		}

		if strings.HasPrefix(line, "*") {
			continue
		}

		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}

		d := Device{
			Serial:     fields[0],
			State:      fields[1],
			Mode:       "adb",
			Raw:        line,
			DriverHint: driverHintFromState(fields[1]),
		}

		for _, kv := range fields[2:] {
			parts := strings.SplitN(kv, ":", 2)
			if len(parts) != 2 {
				continue
			}

			key := parts[0]
			value := strings.ReplaceAll(parts[1], "_", " ")

			switch key {
			case "model":
				d.Model = value
			case "product":
				d.Product = value
			case "device":
				d.Device = value
			case "transport_id":
				d.TransportID = parts[1]
			case "usb":
				d.USB = parts[1]
			}
		}

		result = append(result, d)
	}

	return result
}

func parseFastbootDevices(out string) []Device {
	result := []Device{}

	lines := strings.Split(out, "\n")
	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if line == "" {
			continue
		}

		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}

		if fields[1] != "fastboot" {
			continue
		}

		result = append(result, Device{
			Serial:     fields[0],
			State:      "fastboot",
			Mode:       "fastboot",
			Raw:        line,
			DriverHint: "Fastboot/bootloader detected",
		})
	}

	return result
}

func driverHintFromState(state string) string {
	switch state {
	case "device":
		return "ADB driver OK"
	case "unauthorized":
		return "Allow USB debugging on phone"
	case "offline":
		return "Restart ADB or reinstall ADB driver"
	case "recovery":
		return "Recovery ADB detected"
	case "sideload":
		return "Sideload mode detected"
	case "no permissions":
		return "Permission/driver issue"
	default:
		return state
	}
}

func (a *App) enrichDevice(d *Device) {
	if d.Mode == "adb" && (d.State == "device" || d.State == "recovery") {
		if d.Model == "" {
			d.Model = a.shell(d.Serial, "getprop", "ro.product.model")
		}
		if d.Product == "" {
			d.Product = a.shell(d.Serial, "getprop", "ro.product.device")
		}
		if d.Device == "" {
			d.Device = a.shell(d.Serial, "getprop", "ro.product.device")
		}
	}

	if d.Mode == "fastboot" {
		out, _ := a.run(6*time.Second, a.fastbootPath, "-s", d.Serial, "getvar", "product")
		re := regexp.MustCompile(`(?i)product:\s*(\S+)`)
		if m := re.FindStringSubmatch(out); len(m) > 1 {
			d.Product = m[1]
		}
	}
}

// -----------------------------
// Windows USB/driver detection
// -----------------------------

type WindowsUsbDevice struct {
	FriendlyName string `json:"friendly_name"`
	InstanceId   string `json:"instance_id"`
	Status       string `json:"status"`
	DetectedMode string `json:"detected_mode"`
}

func (a *App) DetectUsbDevices() ([]WindowsUsbDevice, error) {
	script := `$ProgressPreference='SilentlyContinue'; Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like 'USB\*' } | Select-Object FriendlyName, InstanceId, Status | ConvertTo-Json -Compress`

	out, err := a.run(15*time.Second, "powershell", "-NoProfile", "-NonInteractive", "-Command", script)
	if err != nil {
		return nil, err
	}

	out = strings.TrimSpace(out)
	if out == "" || out == "[]" {
		return []WindowsUsbDevice{}, nil
	}

	var single WindowsUsbDevice
	var list []WindowsUsbDevice

	if strings.HasPrefix(out, "{") {
		if err := json.Unmarshal([]byte(out), &single); err != nil {
			return nil, err
		}
		list = append(list, single)
	} else {
		if err := json.Unmarshal([]byte(out), &list); err != nil {
			return nil, err
		}
	}

	for i := range list {
		list[i].DetectedMode = classifyUSB(list[i].InstanceId, list[i].FriendlyName)
	}

	return list, nil
}

func classifyUSB(instanceID string, friendlyName string) string {
	upper := strings.ToUpper(instanceID + " " + friendlyName)

	if strings.Contains(upper, "VID_05C6&PID_9008") {
		return "Qualcomm 9008 EDL"
	}

	if strings.Contains(upper, "VID_0E8D") {
		if containsAny(upper, "PID_2000", "PID_2001", "PID_2006", "PID_200E", "PRELOADER", "BROM", "VCOM") {
			return "MediaTek Preloader/BROM/VCOM"
		}
		return "MediaTek USB device"
	}

	if strings.Contains(upper, "ADB") {
		return "ADB Interface"
	}

	if strings.Contains(upper, "FASTBOOT") || strings.Contains(upper, "BOOTLOADER") {
		return "Fastboot"
	}

	if strings.Contains(upper, "MTP") {
		return "MTP Media Device"
	}

	return ""
}

func containsAny(s string, items ...string) bool {
	for _, item := range items {
		if strings.Contains(s, item) {
			return true
		}
	}
	return false
}

func (a *App) InstallWindowsDriver(infPath string) (string, error) {
	if !strings.EqualFold(filepath.Ext(infPath), ".inf") {
		return "", errors.New("only .inf driver packages are supported")
	}

	abs, err := filepath.Abs(infPath)
	if err != nil {
		return "", err
	}

	if _, err := os.Stat(abs); err != nil {
		return "", err
	}

	return a.run(90*time.Second, a.pnputilPath, "/add-driver", abs, "/install")
}

// -----------------------------
// Diagnostics
// -----------------------------

type DiagnosticReport struct {
	Serial             string   `json:"serial"`
	Mode               string   `json:"mode"`
	Manufacturer       string   `json:"manufacturer"`
	Brand              string   `json:"brand"`
	Model              string   `json:"model"`
	Device             string   `json:"device"`
	AndroidVersion     string   `json:"android_version"`
	SDK                string   `json:"sdk"`
	Chipset            string   `json:"chipset"`
	SecurityPatch      string   `json:"security_patch"`
	BatteryLevel       string   `json:"battery_level"`
	BatteryHealth      string   `json:"battery_health"`
	BatteryStatus      string   `json:"battery_status"`
	BatteryTemperature string   `json:"battery_temperature"`
	BatteryCycleCount  string   `json:"battery_cycle_count"`
	StorageTotal       string   `json:"storage_total"`
	StorageFree        string   `json:"storage_free"`
	GeneratedAt        string   `json:"generated_at"`
	Warnings           []string `json:"warnings"`
}

func (a *App) GetDiagnostics(serial string) (DiagnosticReport, error) {
	report := DiagnosticReport{
		Serial:      serial,
		Mode:        "adb",
		GeneratedAt: time.Now().Format(time.RFC3339),
		Warnings:    []string{},
	}

	if serial == "" {
		return report, errors.New("serial is required")
	}

	report.Manufacturer = a.shell(serial, "getprop", "ro.product.manufacturer")
	report.Brand = a.shell(serial, "getprop", "ro.product.brand")
	report.Model = a.shell(serial, "getprop", "ro.product.model")
	report.Device = a.shell(serial, "getprop", "ro.product.device")
	report.AndroidVersion = a.shell(serial, "getprop", "ro.build.version.release")
	report.SDK = a.shell(serial, "getprop", "ro.build.version.sdk")
	report.Chipset = a.shell(serial, "getprop", "ro.board.platform")
	report.SecurityPatch = a.shell(serial, "getprop", "ro.build.version.security_patch")

	if report.Chipset == "" {
		report.Chipset = a.shell(serial, "getprop", "ro.hardware")
	}

	batteryOut, err := a.run(8*time.Second, a.adbPath, "-s", serial, "shell", "dumpsys", "battery")
	if err != nil {
		report.Warnings = append(report.Warnings, "Battery info unavailable")
	} else {
		parseBattery(&report, batteryOut)
	}

	cycle := a.shell(serial, "cat", "/sys/class/power_supply/battery/cycle_count")
	if cycle != "" {
		report.BatteryCycleCount = cycle
	} else {
		report.Warnings = append(report.Warnings, "Battery cycle count not exposed by this device")
	}

	storageOut, err := a.run(8*time.Second, a.adbPath, "-s", serial, "shell", "df", "-k", "/data")
	if err != nil {
		report.Warnings = append(report.Warnings, "Storage info unavailable")
	} else {
		parseStorage(&report, storageOut)
	}

	if report.Model == "" {
		report.Warnings = append(report.Warnings, "Model could not be read from device")
	}

	return report, nil
}

func parseBattery(report *DiagnosticReport, out string) {
	lines := strings.Split(out, "\n")

	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		parts := strings.SplitN(line, ":", 2)
		if len(parts) != 2 {
			continue
		}

		key := strings.TrimSpace(parts[0])
		value := strings.TrimSpace(parts[1])

		switch key {
		case "level":
			report.BatteryLevel = value + "%"
		case "status":
			report.BatteryStatus = batteryStatus(value)
		case "health":
			report.BatteryHealth = batteryHealth(value)
		case "temperature":
			if temp, err := strconv.Atoi(value); err == nil {
				report.BatteryTemperature = fmt.Sprintf("%.1f°C", float64(temp)/10.0)
			} else {
				report.BatteryTemperature = value
			}
		}
	}
}

func batteryStatus(value string) string {
	switch value {
	case "1":
		return "Unknown"
	case "2":
		return "Charging"
	case "3":
		return "Discharging"
	case "4":
		return "Not charging"
	case "5":
		return "Full"
	default:
		return value
	}
}

func batteryHealth(value string) string {
	switch value {
	case "1":
		return "Unknown"
	case "2":
		return "Good"
	case "3":
		return "Overheat"
	case "4":
		return "Dead"
	case "5":
		return "Over voltage"
	case "6":
		return "Unspecified failure"
	case "7":
		return "Cold"
	default:
		return value
	}
}

func parseStorage(report *DiagnosticReport, out string) {
	lines := strings.Split(out, "\n")

	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if !strings.Contains(line, "/data") {
			continue
		}

		fields := strings.Fields(line)
		if len(fields) >= 4 {
			report.StorageTotal = humanKB(fields[1])
			report.StorageFree = humanKB(fields[3])
			return
		}
	}

	report.Warnings = append(report.Warnings, "Could not parse storage stats")
}

func humanKB(kb string) string {
	value, err := strconv.ParseFloat(kb, 64)
	if err != nil {
		return kb
	}

	mb := value / 1024.0
	gb := mb / 1024.0

	if gb >= 1.0 {
		return fmt.Sprintf("%.1f GB", gb)
	}

	return fmt.Sprintf("%.0f MB", mb)
}

// -----------------------------
// Mode switching
// -----------------------------

func (a *App) RebootADB(serial string, target string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	allowed := map[string][]string{
		"system":     {"reboot"},
		"bootloader": {"reboot", "bootloader"},
		"fastboot":   {"reboot", "bootloader"},
		"recovery":   {"reboot", "recovery"},
		"edl":        {"reboot", "edl"},
		"sideload":   {"reboot", "sideload"},
	}

	args, ok := allowed[target]
	if !ok {
		return "", errors.New("unsupported reboot target")
	}

	cmdArgs := append([]string{"-s", serial}, args...)
	return a.run(20*time.Second, a.adbPath, cmdArgs...)
}

func (a *App) RebootFastboot(serial string, target string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	switch target {
	case "system":
		return a.run(20*time.Second, a.fastbootPath, "-s", serial, "reboot")
	case "bootloader":
		return a.run(20*time.Second, a.fastbootPath, "-s", serial, "reboot-bootloader")
	case "edl":
		return a.run(20*time.Second, a.fastbootPath, "-s", serial, "oem", "edl")
	default:
		return "", errors.New("unsupported fastboot reboot target")
	}
}

// -----------------------------
// Apps / debloat
// -----------------------------

func (a *App) ListPackages(serial string) ([]string, error) {
	out, err := a.run(15*time.Second, a.adbPath, "-s", serial, "shell", "pm", "list", "packages", "-s")
	if err != nil {
		return nil, err
	}

	packages := []string{}

	lines := strings.Split(out, "\n")
	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if !strings.HasPrefix(line, "package:") {
			continue
		}

		pkg := strings.TrimPrefix(line, "package:")
		if isValidPackageName(pkg) {
			packages = append(packages, pkg)
		}
	}

	return packages, nil
}

func isValidPackageName(pkg string) bool {
	return packageRegex.MatchString(pkg)
}

func isCriticalPackage(pkg string) bool {
	critical := []string{
		"android",
		"com.android.systemui",
		"com.android.settings",
		"com.android.providers.settings",
		"com.android.providers.telephony",
		"com.android.phone",
		"com.android.providers.media",
		"com.android.providers.contacts",
		"com.android.providers.downloads",
		"com.android.providers.downloads.ui",
		"com.android.launcher",
		"com.android.launcher3",
		"com.google.android.gms",
		"com.google.android.gsf",
		"com.android.vending",
	}

	for _, c := range critical {
		if pkg == c {
			return true
		}
	}

	if strings.HasPrefix(pkg, "com.android.providers.") {
		return true
	}

	return false
}

func (a *App) DebloatPackage(serial string, pkg string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	if !isValidPackageName(pkg) {
		return "", errors.New("invalid package name")
	}

	if isCriticalPackage(pkg) {
		return "", errors.New("blocked: this package is critical and should not be removed")
	}

	return a.run(20*time.Second, a.adbPath, "-s", serial, "shell", "pm", "uninstall", "-k", "--user", "0", pkg)
}

func (a *App) RestorePackage(serial string, pkg string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	if !isValidPackageName(pkg) {
		return "", errors.New("invalid package name")
	}

	return a.run(20*time.Second, a.adbPath, "-s", serial, "shell", "cmd", "package", "install-existing", pkg)
}

func (a *App) InstallAPK(serial string, apkPath string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	if !strings.EqualFold(filepath.Ext(apkPath), ".apk") {
		return "", errors.New("only .apk files are supported")
	}

	abs, err := filepath.Abs(apkPath)
	if err != nil {
		return "", err
	}

	if _, err := os.Stat(abs); err != nil {
		return "", err
	}

	return a.run(15*time.Minute, a.adbPath, "-s", serial, "install", "-r", abs)
}

// -----------------------------
// Backup
// -----------------------------

func (a *App) BackupMedia(serial string, outputDir string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	if outputDir == "" {
		return "", errors.New("output directory is required")
	}

	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", err
	}

	return a.run(45*time.Minute, a.adbPath, "-s", serial, "pull", "/sdcard/", outputDir)
}

// -----------------------------
// Fastboot flashing
// -----------------------------

func (a *App) FastbootFlash(serial string, partition string, imagePath string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	allowedPartitions := map[string]bool{
		"boot":       true,
		"recovery":   true,
		"system":     true,
		"vendor":     true,
		"vbmeta":     true,
		"dtbo":       true,
		"bootloader": true,
		"radio":      true,
	}

	if !allowedPartitions[partition] {
		return "", errors.New("partition not allowed")
	}

	abs, err := filepath.Abs(imagePath)
	if err != nil {
		return "", err
	}

	if _, err := os.Stat(abs); err != nil {
		return "", err
	}

	return a.run(20*time.Minute, a.fastbootPath, "-s", serial, "flash", partition, abs)
}

func (a *App) FastbootUpdate(serial string, zipPath string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	if !strings.EqualFold(filepath.Ext(zipPath), ".zip") {
		return "", errors.New("only .zip files are supported")
	}

	abs, err := filepath.Abs(zipPath)
	if err != nil {
		return "", err
	}

	if _, err := os.Stat(abs); err != nil {
		return "", err
	}

	return a.run(30*time.Minute, a.fastbootPath, "-s", serial, "update", abs)
}

// -----------------------------
// Report export
// -----------------------------

func (a *App) ExportReportHTML(report DiagnosticReport, outputPath string) (string, error) {
	if outputPath == "" {
		outputPath = fmt.Sprintf("droidfix-report-%s.html", time.Now().Format("20060102-150405"))
	}

	if !strings.EqualFold(filepath.Ext(outputPath), ".html") {
		outputPath += ".html"
	}

	tmpl, err := template.New("report").Parse(reportTemplate)
	if err != nil {
		return "", err
	}

	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, report); err != nil {
		return "", err
	}

	if err := os.WriteFile(outputPath, buf.Bytes(), 0o644); err != nil {
		return "", err
	}

	return outputPath, nil
}

const reportTemplate = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>DroidFix Diagnostic Report</title>
<style>
  body {
    font-family: Segoe UI, Arial, sans-serif;
    background: #f8fafc;
    color: #0f172a;
    margin: 0;
    padding: 24px;
  }
  .card {
    max-width: 900px;
    margin: 0 auto;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 24px;
  }
  h1 {
    margin: 0 0 8px;
    font-size: 28px;
  }
  .sub {
    color: #64748b;
    margin-bottom: 24px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th, td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid #e2e8f0;
    font-size: 14px;
  }
  th {
    width: 260px;
    color: #475569;
  }
  .warning {
    margin-top: 24px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 12px;
    padding: 16px;
  }
</style>
</head>
<body>
<div class="card">
  <h1>DroidFix Diagnostic Report</h1>
  <div class="sub">Generated: {{.GeneratedAt}}</div>

  <table>
    <tr><th>Serial</th><td>{{.Serial}}</td></tr>
    <tr><th>Mode</th><td>{{.Mode}}</td></tr>
    <tr><th>Manufacturer</th><td>{{.Manufacturer}}</td></tr>
    <tr><th>Brand</th><td>{{.Brand}}</td></tr>
    <tr><th>Model</th><td>{{.Model}}</td></tr>
    <tr><th>Device</th><td>{{.Device}}</td></tr>
    <tr><th>Android Version</th><td>{{.AndroidVersion}}</td></tr>
    <tr><th>SDK</th><td>{{.SDK}}</td></tr>
    <tr><th>Chipset / Platform</th><td>{{.Chipset}}</td></tr>
    <tr><th>Security Patch</th><td>{{.SecurityPatch}}</td></tr>
    <tr><th>Battery Level</th><td>{{.BatteryLevel}}</td></tr>
    <tr><th>Battery Health</th><td>{{.BatteryHealth}}</td></tr>
    <tr><th>Battery Status</th><td>{{.BatteryStatus}}</td></tr>
    <tr><th>Battery Temperature</th><td>{{.BatteryTemperature}}</td></tr>
    <tr><th>Battery Cycle Count</th><td>{{.BatteryCycleCount}}</td></tr>
    <tr><th>Storage Total</th><td>{{.StorageTotal}}</td></tr>
    <tr><th>Storage Free</th><td>{{.StorageFree}}</td></tr>
  </table>

  {{if .Warnings}}
  <div class="warning">
    <strong>Warnings</strong>
    <ul>
      {{range .Warnings}}
      <li>{{.}}</li>
      {{end}}
    </ul>
  </div>
  {{end}}
</div>
</body>
</html>
`

// -----------------------------
// File dialogs (Wails v2)
// -----------------------------

func (a *App) PickFile(title string, filter string) (string, error) {
	file, err := wailsruntime.OpenFileDialog(a.ctx, wailsruntime.OpenDialogOptions{
		Title: title,
		Filters: []wailsruntime.FileFilter{
			{DisplayName: filter, Pattern: filter},
		},
	})
	if err != nil {
		return "", err
	}
	return file, nil
}

func (a *App) PickDirectory(title string) (string, error) {
	dir, err := wailsruntime.OpenDirectoryDialog(a.ctx, wailsruntime.OpenDialogOptions{
		Title: title,
	})
	if err != nil {
		return "", err
	}
	return dir, nil
}

// -----------------------------
// Wireless debugging
// -----------------------------

type WirelessService struct {
	Name    string `json:"name"`
	Service string `json:"service"`
	Address string `json:"address"`
}

func (a *App) GetDeviceIp(serial string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}

	re := regexp.MustCompile(`src\s+(\d+\.\d+\.\d+\.\d+)`)

	out := a.shell(serial, "ip", "route")
	for _, line := range strings.Split(out, "\n") {
		if strings.Contains(line, "wlan0") {
			if m := re.FindStringSubmatch(line); len(m) > 1 {
				return m[1], nil
			}
		}
	}

	if m := re.FindStringSubmatch(out); len(m) > 1 {
		return m[1], nil
	}

	out2 := a.shell(serial, "ip", "addr", "show", "wlan0")
	re2 := regexp.MustCompile(`inet\s+(\d+\.\d+\.\d+\.\d+)`)
	if m := re2.FindStringSubmatch(out2); len(m) > 1 {
		return m[1], nil
	}

	return "", errors.New("could not read device Wi-Fi IP")
}

func (a *App) EnableTcpip(serial string, port string) (string, error) {
	if serial == "" {
		return "", errors.New("serial is required")
	}
	if port == "" {
		port = "5555"
	}
	return a.run(10*time.Second, a.adbPath, "-s", serial, "tcpip", port)
}

func (a *App) WirelessPair(address string, code string) (string, error) {
	if address == "" || code == "" {
		return "", errors.New("pairing address and code are required")
	}
	return a.run(20*time.Second, a.adbPath, "pair", address, code)
}

func (a *App) WirelessConnect(address string) (string, error) {
	if address == "" {
		return "", errors.New("address is required")
	}
	return a.run(15*time.Second, a.adbPath, "connect", address)
}

func (a *App) WirelessDisconnect(address string) (string, error) {
	args := []string{"disconnect"}
	if address != "" {
		args = append(args, address)
	}
	return a.run(10*time.Second, a.adbPath, args...)
}

func (a *App) DiscoverWireless() ([]WirelessService, error) {
	out, err := a.run(6*time.Second, a.adbPath, "mdns", "services")
	if err != nil {
		return nil, err
	}

	services := []WirelessService{}
	lines := strings.Split(out, "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "adb_mdns") || strings.HasPrefix(line, "List of") {
			continue
		}

		fields := strings.Fields(line)
		if len(fields) >= 3 {
			services = append(services, WirelessService{
				Name:    fields[0],
				Service: fields[1],
				Address: fields[len(fields)-1],
			})
		}
	}

	return services, nil
}
