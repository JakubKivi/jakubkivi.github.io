const b64ToUint8 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

var logged = false;
let diaryDates = [];
let fpInstance = null;


async function initDiaryDatepicker() {
    try {
        const response = await fetch('diary/dates.json');
        if (!response.ok) throw new Error("Failed to fetch dates.json");
        
        const fetchedDates = await response.json(); 
        
        // Sort chronologically
        diaryDates = fetchedDates.sort((a, b) => new Date(a) - new Date(b)); 
        
        fpInstance = flatpickr("#journalDate", {
            enable: diaryDates,
            dateFormat: "Y-m-d",
            defaultDate: diaryDates.slice(-1) || null,
            onChange: function(selectedDates, dateStr, instance) {
                updateArrowsState(dateStr);
                if (typeof onChangeDateDiary === 'function') {
                    onChangeDateDiary();
                }
            }
        });

        // Init arrows state for the starting date
        const initialDate = document.getElementById("journalDate").value;
        if (initialDate) updateArrowsState(initialDate);

    } catch (error) {
        console.error("Calendar initialization failed:", error);
    }
}

// Call on load
document.addEventListener("DOMContentLoaded", initDiaryDatepicker);

async function decryptEntry() {
  const date = document.getElementById("journalDate").value;
  const pwd = document.getElementById("journalPwd").value;
  const out = document.getElementById("journalOutput");

  if (!pwd) return;

  try {
    file = `diary/${date}.json`;
    const res = await fetch(file);

    if (!res.ok) {
      out.textContent = "No entry for a given date";
      if (!out.classList.contains("journalTextInfoBlink")) {
        out.classList.add("journalTextInfoBlink");
      } else {
        out.classList.remove("journalTextInfoBlink");
        void out.offsetWidth;
        out.classList.add("journalTextInfoBlink");
      }
      return;
    }

    const data = await res.json();

    // Import password
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(pwd),
      "PBKDF2",
      false,
      ["deriveKey"],
    );

    // Derive key
    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: b64ToUint8(data.salt),
        iterations: 1000000,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );

    // Decrypt content
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToUint8(data.iv) },
      key,
      b64ToUint8(data.ciphertext),
    );

    out.textContent = new TextDecoder().decode(decrypted);
    out.classList.remove("journalTextInfo");
    logged = true;
    document.getElementById("diary-description").style.display = "none";
  } catch (e) {
    out.textContent = "Invalid password";
    if (!out.classList.contains("journalTextInfoBlink")) {
      out.classList.add("journalTextInfoBlink");
    } else {
      out.classList.remove("journalTextInfoBlink");
      void out.offsetWidth;
      out.classList.add("journalTextInfoBlink");
    }
    logged = false;
  }
}

function onChangeDateDiary() {
  if (logged || document.getElementById("journalPwd").value != "") {
    decryptEntry();
  }
}

function arrowDiary(direction) {
    if (!diaryDates.length || !fpInstance) return;

    const currentDate = document.getElementById("journalDate").value;
    const currentIndex = diaryDates.indexOf(currentDate);

    // Prevent action if date is not in array
    if (currentIndex === -1) return; 

    // direction: false -> left, true -> right
    let newIndex = direction ? currentIndex + 1 : currentIndex - 1;

    // Check boundaries
    if (newIndex >= 0 && newIndex < diaryDates.length) {
        const newDate = diaryDates[newIndex];
        
        // Set new date and trigger onChange event (true)
        fpInstance.setDate(newDate, true);

        if (typeof logged !== 'undefined' && (logged || document.getElementById("journalPwd").value != "")) {
            if (typeof decryptEntry === 'function') {
                decryptEntry();
            }
        }
    }
}

function updateArrowsState(currentDate) {
    const currentIndex = diaryDates.indexOf(currentDate);
    const arrowLeft = document.getElementById("diaryArrowLeft");
    const arrowRight = document.getElementById("diaryArrowRight");

    if (!arrowLeft || !arrowRight) return;

    // Disable left arrow if first element
    if (currentIndex <= 0) {
        arrowLeft.classList.add("arrow-inactive");
    } else {
        arrowLeft.classList.remove("arrow-inactive");
    }

    // Disable right arrow if last element
    if (currentIndex >= diaryDates.length - 1 || currentIndex === -1) {
        arrowRight.classList.add("arrow-inactive");
    } else {
        arrowRight.classList.remove("arrow-inactive");
    }
}
