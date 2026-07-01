// Konfigurasi API
const API_KEY = import.meta.env.VITE_API_KEY;
const BASE_URL = import.meta.env.VITE_API_URL;

// State Aplikasi
let currentUnit = localStorage.getItem("weatherUnit") || "C";
let currentWeatherData = null;
let favorites = JSON.parse(localStorage.getItem("weatherFavorites")) || [];
let map = null;
let mapMarker = null;

// Selektor DOM
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const locationBtn = document.getElementById("location-btn");
const loadingIndicator = document.getElementById("loading-indicator");
const errorMessage = document.getElementById("error-message");
const weatherDashboard = document.getElementById("weather-dashboard");
const themeToggle = document.getElementById("theme-toggle");
const unitToggle = document.getElementById("unit-toggle");
const favoritesList = document.getElementById("favorites-list");
const favToggleBtn = document.getElementById("fav-toggle-btn");

// --- Inisialisasi Aplikasi ---
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initMap(); 
  updateUnitToggleButton();
  renderFavorites();
  getDeviceLocation(); 
});

// --- Fitur Peta (Leaflet.js) ---
function initMap() {
  // Membuat objek peta ke Jakarta sebagai fallback awal
  map = L.map('map', {
    zoomControl: true,
    boxZoom: true,
    trackResize: true
  }).setView([-6.2088, 106.8456], 10);

  // Menggunakan OpenStreetMap standar tile layer
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);

  // PERBAIKAN: Trigger berlapis & resize event untuk memastikan peta ter-render penuh tanpa pecah/kosong sebagian
  setTimeout(() => {
    map.invalidateSize(true);
  }, 200);

  setTimeout(() => {
    map.invalidateSize(true);
    window.dispatchEvent(new Event('resize'));
  }, 700);

  // Event Klik Peta untuk memuat cuaca
  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    fetchWeatherData({ type: "coords", lat: lat, lon: lng });
  });
}

function updateMapLocation(lat, lon, locationName) {
  if (!map) return;
  
  // Memaksa peta kalkulasi ulang dimensinya sesaat sebelum berpindah lokasi
  map.invalidateSize(true);
  
  // Pindahkan view peta ke tempat tujuan secara halus
  map.setView([lat, lon], 12);
  
  // Jeda waktu cadangan setelah posisi berubah agar kotak rendering terisi penuh
  setTimeout(() => {
    map.invalidateSize(true);
  }, 200);

  // Update posisi penanda (Marker) di peta
  if (mapMarker) {
    mapMarker.setLatLng([lat, lon]);
  } else {
    mapMarker = L.marker([lat, lon]).addTo(map);
  }
  
  mapMarker.bindPopup(`<b>${locationName}</b><br>Menampilkan cuaca wilayah ini.`).openPopup();
}

// --- Fitur Tema (Dark / Light) ---
themeToggle.addEventListener("click", () => {
  const currentTheme = document.documentElement.getAttribute("data-theme");
  const newTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", newTheme);
  localStorage.setItem("weatherTheme", newTheme);
});

function initTheme() {
  const savedTheme = localStorage.getItem("weatherTheme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
}

// --- Fitur Konverter Satuan Suhu ---
unitToggle.addEventListener("click", () => {
  currentUnit = currentUnit === "C" ? "F" : "C";
  localStorage.setItem("weatherUnit", currentUnit);
  updateUnitToggleButton();
  if (currentWeatherData) {
    displayWeatherData(currentWeatherData);
  }
});

function updateUnitToggleButton() {
  unitToggle.textContent = currentUnit === "C" ? "To °F" : "To °C";
}

function convertTemp(kelvin) {
  if (currentUnit === "F") {
    return `${Math.round(((kelvin - 273.15) * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(kelvin - 273.15)}°C`;
}

// --- Integrasi API & Penanganan Asinkron ---
async function fetchWeatherData(query) {
  showLoading(true);
  showError(false);
  weatherDashboard.classList.add("hidden");

  try {
    let url = "";
    if (query.type === "city") {
      url = `${BASE_URL}?q=${encodeURIComponent(query.value)}&appid=${API_KEY}&lang=id`;
    } else if (query.type === "coords") {
      url = `${BASE_URL}?lat=${query.lat}&lon=${query.lon}&appid=${API_KEY}&lang=id`;
    }

    if (url.startsWith("http://")) {
      url = url.replace("http://", "https://");
    }

    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("Kota tidak ditemukan. Periksa kembali ejaan Anda.");
      } else if (response.status === 401) {
        throw new Error("API Key belum aktif atau salah.");
      }
      throw new Error(`Gagal mengambil data (Status: ${response.status})`);
    }

    const data = await response.json();
    currentWeatherData = data;
    displayWeatherData(data);
    updateFavButtonState(data.name);
    
    // Otomatis arahkan koordinat peta ke lokasi baru hasil pencarian
    updateMapLocation(data.coord.lat, data.coord.lon, data.name);

  } catch (error) {
    console.error("Detail Error:", error);
    showError(true, error.message || "Terjadi kesalahan jaringan atau server.");
  } finally {
    showLoading(false);
  }
}

// --- Menampilkan Data ke DOM ---
function displayWeatherData(data) {
  weatherDashboard.classList.remove("hidden");

  document.getElementById("city-name").textContent = `${data.name}, ${data.sys.country}`;
  document.getElementById("weather-icon").src = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;
  document.getElementById("current-temp").textContent = convertTemp(data.main.temp).replace(/°[CF]/, "");
  document.querySelector(".unit-label").textContent = `°${currentUnit}`;
  document.getElementById("weather-condition").textContent = data.weather[0].description;

  document.getElementById("feels-like").textContent = convertTemp(data.main.feels_like);
  document.getElementById("humidity").textContent = data.main.humidity;
  document.getElementById("wind-speed").textContent = `${data.wind.speed} m/s`;
  document.getElementById("pressure").textContent = `${data.main.pressure} hPa`;
  document.getElementById("visibility").textContent = `${(data.visibility / 1000).toFixed(1)} km`;

  document.getElementById("max-temp").textContent = convertTemp(data.main.temp_max);
  document.getElementById("min-temp").textContent = convertTemp(data.main.temp_min);
  document.getElementById("sunrise").textContent = formatTime(data.sys.sunrise);
  document.getElementById("sunset").textContent = formatTime(data.sys.sunset);
}

function formatTime(timestamp) {
  const date = new Date(timestamp * 1000);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// --- Fitur Geolokasi ---
locationBtn.addEventListener("click", getDeviceLocation);

function getDeviceLocation() {
  if (!navigator.geolocation) {
    showError(true, "Geolokasi tidak didukung oleh browser Anda.");
    return;
  }

  showLoading(true);
  navigator.geolocation.getCurrentPosition(
    (position) => {
      fetchWeatherData({
        type: "coords",
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      });
    },
    () => {
      showLoading(false);
      showError(true, "Gagal memperoleh lokasi pengguna. Aktifkan izin lokasi.");
    },
  );
}

// --- Penanganan Form Pencarian ---
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = searchInput.value.trim();
  if (!value) {
    showError(true, "Input pencarian tidak boleh kosong.");
    return;
  }
  fetchWeatherData({ type: "city", value });
});

// --- Fitur Daftar Kota Favorit ---
favToggleBtn.addEventListener("click", () => {
  if (!currentWeatherData) return;
  const cityName = currentWeatherData.name;

  if (favorites.includes(cityName)) {
    favorites = favorites.filter((city) => city !== cityName);
  } else {
    favorites.push(cityName);
  }

  localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
  renderFavorites();
  updateFavButtonState(cityName);
});

function renderFavorites() {
  favoritesList.innerHTML = "";
  favorites.forEach((city) => {
    const li = document.createElement("li");

    const nameSpan = document.createElement("span");
    nameSpan.textContent = city;
    nameSpan.classList.add("fav-item-name");
    nameSpan.addEventListener("click", () => fetchWeatherData({ type: "city", value: city }));

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Hapus";
    deleteBtn.classList.add("btn-delete");
    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeFavorite(city);
    });

    li.appendChild(nameSpan);
    li.appendChild(deleteBtn);
    favoritesList.appendChild(li);
  });
}

function removeFavorite(city) {
  favorites = favorites.filter((item) => item !== city);
  localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
  renderFavorites();
  if (currentWeatherData && currentWeatherData.name === city) {
    updateFavButtonState(city);
  }
}

function updateFavButtonState(cityName) {
  if (favorites.includes(cityName)) {
    favToggleBtn.textContent = "⭐ Tersimpan di Favorit";
    favToggleBtn.style.backgroundColor = "#ffc107";
    favToggleBtn.style.color = "#333333"; // PERBAIKAN: Kontras teks saat tombol aktif berwarna kuning
  } else {
    favToggleBtn.textContent = "☆ Favoritkan";
    favToggleBtn.style.backgroundColor = "transparent";
    favToggleBtn.style.color = "var(--text-color)"; // Mengikuti warna tema
  }
}

// --- Helper UI State ---
function showLoading(isLoading) {
  if (isLoading) loadingIndicator.classList.remove("hidden");
  else loadingIndicator.classList.add("hidden");
}

// PERBAIKAN: Menghapus kurung kurawal '}' ekstra yang sebelumnya merusak pembacaan skrip
function showError(isError, message = "") {
  if (isError) {
    errorMessage.textContent = message;
    errorMessage.classList.remove("hidden");
  } else {
    errorMessage.classList.add("hidden");
  }
}