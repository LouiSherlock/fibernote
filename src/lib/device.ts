const DEVICE_KEY = "cloud-notes-device-id";
const REGISTER_TTL = 5 * 60 * 1000;

let lastRegisteredId: string | null = null;
let lastRegisteredAt = 0;
let registration: Promise<void> | null = null;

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
  lastRegisteredId = null;
  lastRegisteredAt = 0;
  registration = null;
}

export async function registerDevice() {
  const id = getDeviceId();
  const fresh =
    lastRegisteredId === id && Date.now() - lastRegisteredAt < REGISTER_TTL;
  if (fresh) return;
  if (registration) return registration;

  registration = (async () => {
    const response = await fetch("/api/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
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
    lastRegisteredId = id;
    lastRegisteredAt = Date.now();
  })();

  try {
    await registration;
  } finally {
    registration = null;
  }
}
