export namespace main {
	
	export class Device {
	    serial: string;
	    state: string;
	    mode: string;
	    model: string;
	    product: string;
	    device: string;
	    transport_id: string;
	    usb: string;
	    driver_hint: string;
	    raw: string;
	
	    static createFrom(source: any = {}) {
	        return new Device(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serial = source["serial"];
	        this.state = source["state"];
	        this.mode = source["mode"];
	        this.model = source["model"];
	        this.product = source["product"];
	        this.device = source["device"];
	        this.transport_id = source["transport_id"];
	        this.usb = source["usb"];
	        this.driver_hint = source["driver_hint"];
	        this.raw = source["raw"];
	    }
	}
	export class DiagnosticReport {
	    serial: string;
	    mode: string;
	    manufacturer: string;
	    brand: string;
	    model: string;
	    device: string;
	    android_version: string;
	    sdk: string;
	    chipset: string;
	    security_patch: string;
	    battery_level: string;
	    battery_health: string;
	    battery_status: string;
	    battery_temperature: string;
	    battery_cycle_count: string;
	    storage_total: string;
	    storage_free: string;
	    generated_at: string;
	    warnings: string[];
	
	    static createFrom(source: any = {}) {
	        return new DiagnosticReport(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serial = source["serial"];
	        this.mode = source["mode"];
	        this.manufacturer = source["manufacturer"];
	        this.brand = source["brand"];
	        this.model = source["model"];
	        this.device = source["device"];
	        this.android_version = source["android_version"];
	        this.sdk = source["sdk"];
	        this.chipset = source["chipset"];
	        this.security_patch = source["security_patch"];
	        this.battery_level = source["battery_level"];
	        this.battery_health = source["battery_health"];
	        this.battery_status = source["battery_status"];
	        this.battery_temperature = source["battery_temperature"];
	        this.battery_cycle_count = source["battery_cycle_count"];
	        this.storage_total = source["storage_total"];
	        this.storage_free = source["storage_free"];
	        this.generated_at = source["generated_at"];
	        this.warnings = source["warnings"];
	    }
	}
	export class WindowsUsbDevice {
	    friendly_name: string;
	    instance_id: string;
	    status: string;
	    detected_mode: string;
	
	    static createFrom(source: any = {}) {
	        return new WindowsUsbDevice(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.friendly_name = source["friendly_name"];
	        this.instance_id = source["instance_id"];
	        this.status = source["status"];
	        this.detected_mode = source["detected_mode"];
	    }
	}
	export class WirelessService {
	    name: string;
	    service: string;
	    address: string;
	
	    static createFrom(source: any = {}) {
	        return new WirelessService(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.service = source["service"];
	        this.address = source["address"];
	    }
	}

}

