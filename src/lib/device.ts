const DEVICE_KEY = "cloud-notes-device-id";

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function clearDeviceId() {
  localStorage.removeItem(DEVICE_KEY);
}

export async function registerDevice() {
  const response = await fetch("/api/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: getDeviceId(),
      name: navigator.userAgent.slice(0, 100) || "Web browser",
      platform: "web",
    }),
  });
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
    throw new Error("Your session has expired.");
  }
  if (!response.ok) {
    throw new Error(`Device registration failed: ${response.status}`);
  }
}
