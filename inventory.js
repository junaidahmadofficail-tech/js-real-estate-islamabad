(() => {
  "use strict";

  const databaseName = "js-real-estate-local-inventory";
  const databaseVersion = 1;
  const maxPhotos = 8;
  const maxPhotoBytes = 5 * 1024 * 1024;
  const whatsappDefault = "03360994036";
  const form = document.getElementById("localPostAdForm");
  const grid = document.getElementById("localInventoryGrid");
  const postDialog = document.getElementById("postInventoryDialog");
  const detailDialog = document.getElementById("listingDetailDialog");
  const formStatus = document.getElementById("localInventoryStatus");
  const photoInput = document.getElementById("localPhotos");
  const photoPreviewList = document.getElementById("localPhotoPreviews");
  const photoDropzone = document.getElementById("localPhotoDropzone");
  const saveButton = document.getElementById("saveLocalListing");

  let database;
  let listings = [];
  let draftPhotos = [];
  let selectedQuickFilter = "all";
  let cardObjectUrls = [];
  let detailObjectUrls = [];

  const demoListings = [
    {
      id: "demo-i14-rental",
      isDemo: true,
      purpose: "Rent",
      type: "Upper Portion",
      title: "Demo: Family upper portion in Sector I-14/4",
      city: "Islamabad",
      sector: "I-14/4",
      nearest: ["Main Rohi Chowk", "Local market"],
      price: 45000,
      deposit: 90000,
      advance: 45000,
      dealType: "Direct",
      agent: "Junaid Ahmed",
      phone: whatsappDefault,
      portionType: "Upper Portion",
      bedrooms: 3,
      bathrooms: 2,
      kitchens: 1,
      kitchenStyle: "Closed",
      parkingCapacity: "1 car · porch",
      layoutFeatures: ["Independent Gate", "Separate Meter", "TV Lounge", "Car Parking"],
      gas: "Installed (Active)",
      waterSupply: ["CDA Water Supply", "CDA Water Tanker"],
      powerFeatures: ["WAPDA / IESCO Meter", "UPS Wiring"],
      amenities: ["Balcony / Terrace", "School / Market Nearby"],
      images: [],
      createdAt: "2025-01-03T08:00:00.000Z",
    },
    {
      id: "demo-i143-sale",
      isDemo: true,
      purpose: "Sale",
      type: "House",
      title: "Demo: 5 marla family home near I-14 Markaz",
      city: "Islamabad",
      sector: "I-14/1",
      nearest: ["I-14 Markaz", "Mosque"],
      price: 18500000,
      deposit: 0,
      advance: 0,
      dealType: "Agency",
      agent: "Junaid Ahmed",
      phone: whatsappDefault,
      portionType: "Full House",
      bedrooms: 4,
      bathrooms: 4,
      kitchens: 2,
      kitchenStyle: "Closed",
      parkingCapacity: "1 car · porch",
      layoutFeatures: ["Independent Gate", "Separate Meter", "TV Lounge", "Drawing Room", "Car Parking"],
      gas: "Applied / Pending",
      waterSupply: ["Boring / Borewell", "CDA Water Supply"],
      powerFeatures: ["WAPDA / IESCO Meter", "Solar Ready"],
      amenities: ["Tiled / Marble Flooring", "Corner Plot", "Mosque Nearby"],
      images: [],
      createdAt: "2025-01-02T08:00:00.000Z",
    },
    {
      id: "demo-i163-project",
      isDemo: true,
      purpose: "Project Unit",
      type: "Apartment/Flat",
      title: "Demo: PHA apartment listing · I-16/3",
      city: "Islamabad",
      sector: "I-16/3 PHA Apartments",
      nearest: ["I-16/3", "Sector mosque"],
      price: 8200000,
      deposit: 0,
      advance: 0,
      dealType: "Shared Inventory",
      agent: "Samira Hameed",
      phone: whatsappDefault,
      portionType: "Not Applicable",
      bedrooms: 2,
      bathrooms: 2,
      kitchens: 1,
      kitchenStyle: "Closed",
      parkingCapacity: "Dedicated slot",
      layoutFeatures: ["Separate Meter", "Car Parking"],
      gas: "Not Installed",
      waterSupply: ["CDA Water Supply"],
      powerFeatures: ["WAPDA / IESCO Meter"],
      amenities: ["Balcony / Terrace", "Security / CCTV", "School / Market Nearby"],
      images: [],
      createdAt: "2025-01-01T08:00:00.000Z",
    },
  ];

  const databaseReady = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support IndexedDB, which is needed to store local listings."));
      return;
    }

    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("listings")) {
        db.createObjectStore("listings", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings");
      }
    };
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error || new Error("Could not open browser storage."));
  });

  function runTransaction(storeNames, mode, action) {
    return databaseReady.then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(storeNames, mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error("Browser storage request failed."));
      transaction.onabort = () => reject(transaction.error || new Error("Browser storage request was cancelled."));
      action(transaction, (value) => { result = value; });
    }));
  }

  function readAllListings() {
    return runTransaction(["listings"], "readonly", (transaction, setResult) => {
      const request = transaction.objectStore("listings").getAll();
      request.onsuccess = () => setResult(request.result);
    });
  }

  function saveListing(listing) {
    return runTransaction(["listings"], "readwrite", (transaction) => {
      transaction.objectStore("listings").put(listing);
    });
  }

  function removeListing(id) {
    return runTransaction(["listings"], "readwrite", (transaction) => {
      transaction.objectStore("listings").delete(id);
    });
  }

  function seedDemoListingsOnce() {
    return databaseReady.then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(["listings", "settings"], "readwrite");
      const store = transaction.objectStore("listings");
      const settings = transaction.objectStore("settings");
      let isSeeded;
      let hasListings;
      let requestsReady = 0;
      const finishReads = () => {
        requestsReady += 1;
        if (requestsReady !== 2) return;
        if (isSeeded) return;
        if (!hasListings) demoListings.forEach((listing) => store.put(listing));
        settings.put(true, "demoSeeded");
      };
      settings.get("demoSeeded").onsuccess = (event) => {
        isSeeded = Boolean(event.target.result);
        finishReads();
      };
      store.count().onsuccess = (event) => {
        hasListings = event.target.result > 0;
        finishReads();
      };
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("Could not prepare demo listings."));
      transaction.onabort = () => reject(transaction.error || new Error("Could not prepare demo listings."));
    }));
  }

  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  function formatPrice(value, purpose) {
    const numericPrice = Number(value);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) return "Price on request";
    const amount = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(numericPrice);
    return `PKR ${amount}${purpose === "Rent" ? " / month" : ""}`;
  }

  function normalizePhone(value) {
    const digits = String(value || whatsappDefault).replace(/\D/g, "");
    if (digits.startsWith("0")) return `92${digits.slice(1)}`;
    if (digits.startsWith("92")) return digits;
    return `92${digits}`;
  }

  function makeWhatsAppUrl(phone, title) {
    const message = `Assalam-o-Alaikum, I am interested in: ${title}`;
    return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(message)}`;
  }

  function createObjectUrl(blob, targetList) {
    const url = URL.createObjectURL(blob);
    targetList.push(url);
    return url;
  }

  function releaseUrls(urls) {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.length = 0;
  }

  function listCard(listing) {
    const image = listing.images?.[listing.coverPhotoIndex] || listing.images?.[0];
    const cover = image?.blob
      ? `<img src="${createObjectUrl(image.blob, cardObjectUrls)}" alt="${escapeHTML(image.caption || listing.title)}">`
      : '<div class="app-cover-placeholder" aria-hidden="true">⌂</div>';
    const featureLabels = [
      Number(listing.bedrooms) > 0 ? `${listing.bedrooms} beds` : "",
      Number(listing.bathrooms) > 0 ? `${listing.bathrooms} baths` : "",
      listing.portionType && listing.portionType !== "Not Applicable" ? listing.portionType : "",
    ].filter(Boolean);
    const water = (listing.waterSupply || []).slice(0, 2);
    const parking = (listing.layoutFeatures || []).includes("Car Parking") ? "Parking" : "";
    const utilities = [
      listing.gas && listing.gas !== "Not specified" ? `Gas: ${listing.gas}` : "",
      ...water,
      parking,
    ].filter(Boolean);
    const imageCount = listing.images?.length || 0;
    const phone = normalizePhone(listing.phone);
    const demoBadge = listing.isDemo ? '<span class="app-demo-badge">DEMO · example only</span>' : "";
    const editDelete = listing.isDemo ? "" : `
      <button type="button" data-edit-listing="${escapeHTML(listing.id)}">Edit</button>
      <button class="app-delete-button" type="button" data-delete-listing="${escapeHTML(listing.id)}">Delete</button>`;

    return `
      <article class="app-listing-card">
        <div class="app-listing-cover">
          ${cover}
          <span class="app-cover-badge">${escapeHTML(listing.purpose === "Sale" ? "BUY" : listing.purpose.toUpperCase())}</span>
          <span class="app-photo-count">${imageCount} photo${imageCount === 1 ? "" : "s"}</span>
          ${demoBadge}
        </div>
        <div class="app-listing-body">
          <p class="app-listing-price">${escapeHTML(formatPrice(listing.price, listing.purpose))}</p>
          <h3>${escapeHTML(listing.title)}</h3>
          <p class="app-listing-location">${escapeHTML(listing.sector)} · ${escapeHTML(listing.city || "Islamabad")}</p>
          <p class="app-listing-agent">${escapeHTML(listing.nearest?.join(" · ") || "Landmark not specified")}</p>
          <div class="app-listing-specs">${featureLabels.map((label) => `<span>${escapeHTML(label)}</span>`).join("")}</div>
          <div class="app-listing-utilities">${utilities.map(escapeHTML).join(" · ") || "Utilities not specified"}</div>
          <div class="app-card-actions">
            <button class="app-details-button" type="button" data-view-listing="${escapeHTML(listing.id)}">View details</button>
            <a href="tel:+${phone}" aria-label="Call ${escapeHTML(listing.agent || "property agent")}">Call</a>
            <a href="${makeWhatsAppUrl(listing.phone, listing.title)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            ${editDelete}
          </div>
        </div>
      </article>`;
  }

  function matchesQuickFilter(listing) {
    if (["Sale", "Rent", "Project Unit"].includes(selectedQuickFilter)) {
      return listing.purpose === selectedQuickFilter;
    }
    if (selectedQuickFilter !== "all") return listing.type === selectedQuickFilter;
    return true;
  }

  function renderInventory() {
    releaseUrls(cardObjectUrls);
    const query = document.getElementById("localInventorySearch").value.trim().toLowerCase();
    const sector = document.getElementById("localInventorySector").value;
    const type = document.getElementById("localInventoryType").value;
    const filtered = listings.filter((listing) => {
      const searchable = [listing.title, listing.sector, listing.city, ...(listing.nearest || [])]
        .join(" ").toLowerCase();
      const sectorMatches = sector === "all" || (sector === "Other"
        ? !["I-14", "I-15", "I-16/3", "Faisal Town", "Faisal Hills", "Blue Area", "Top City"].some((area) => listing.sector.toLowerCase().includes(area.toLowerCase()))
        : listing.sector.toLowerCase().includes(sector.toLowerCase()));
      return matchesQuickFilter(listing)
        && (type === "all" || listing.type === type)
        && sectorMatches
        && searchable.includes(query);
    });

    if (!filtered.length && !listings.length) {
      grid.innerHTML = '<p class="inventory-empty">No listings are saved on this browser yet. Post an ad to add your first property.</p>';
      return;
    }
    if (!filtered.length) {
      grid.innerHTML = '<p class="inventory-empty">No listings match these filters. Try another sector or add a new property.</p>';
      return;
    }
    grid.innerHTML = filtered.map(listCard).join("");
  }

  function setQuickFilter(value) {
    selectedQuickFilter = value;
    document.querySelectorAll("[data-inventory-filter]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.inventoryFilter === value));
    });
    renderInventory();
  }

  function setFormValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value ?? "";
  }

  function setChecks(name, values) {
    const selected = new Set(values || []);
    document.querySelectorAll(`input[name="${name}"]`).forEach((input) => {
      input.checked = selected.has(input.value);
    });
  }

  function checkedValues(name) {
    return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
  }

  function releaseDraftPhotos() {
    draftPhotos.forEach((photo) => URL.revokeObjectURL(photo.src));
    draftPhotos = [];
  }

  function renderDraftPhotos() {
    photoPreviewList.innerHTML = draftPhotos.map((photo, index) => `
      <div class="photo-preview-item">
        <img src="${photo.src}" alt="Listing photo ${index + 1}">
        <div>
          <label class="inventory-label" for="photoCaption${index}">${photo.isCover ? "Cover photo" : `Photo ${index + 1}`} caption</label>
          <input id="photoCaption${index}" data-photo-caption="${index}" maxlength="120" value="${escapeHTML(photo.caption)}" placeholder="Optional caption">
        </div>
        <div class="photo-preview-actions">
          <button type="button" data-photo-cover="${index}">${photo.isCover ? "Cover ✓" : "Set cover"}</button>
          <button type="button" data-photo-move="${index}" data-direction="-1" aria-label="Move photo up" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-photo-move="${index}" data-direction="1" aria-label="Move photo down" ${index === draftPhotos.length - 1 ? "disabled" : ""}>↓</button>
          <button class="photo-remove" type="button" data-photo-remove="${index}">Remove</button>
        </div>
      </div>`).join("");
  }

  function addPhotoFiles(files) {
    const status = [];
    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        status.push(`${file.name}: use JPG, PNG, or WEBP.`);
        continue;
      }
      if (file.size > maxPhotoBytes) {
        status.push(`${file.name}: maximum file size is 5 MB.`);
        continue;
      }
      if (draftPhotos.length >= maxPhotos) {
        status.push(`A listing can have no more than ${maxPhotos} photos.`);
        break;
      }
      draftPhotos.push({
        blob: file,
        src: URL.createObjectURL(file),
        caption: "",
        isCover: draftPhotos.length === 0,
      });
    }
    formStatus.textContent = status.join(" ");
    renderDraftPhotos();
  }

  function resetPostForm() {
    form.reset();
    setFormValue("localListingId", "");
    setFormValue("localCity", "Islamabad");
    setFormValue("localSector", "I-14/4");
    setFormValue("localAgent", "Junaid Ahmed");
    setFormValue("localPhone", whatsappDefault);
    setFormValue("localBedrooms", "0");
    setFormValue("localBathrooms", "0");
    setFormValue("localKitchens", "1");
    releaseDraftPhotos();
    photoInput.value = "";
    formStatus.textContent = "";
    document.getElementById("postInventoryTitle").textContent = "Post a property listing";
    saveButton.textContent = "Save Listing";
    renderDraftPhotos();
  }

  function openPostDialog(listing) {
    resetPostForm();
    if (listing) {
      document.getElementById("postInventoryTitle").textContent = "Edit property listing";
      saveButton.textContent = "Save Changes";
      setFormValue("localListingId", listing.id);
      setFormValue("localPurpose", listing.purpose);
      setFormValue("localPropertyType", listing.type);
      setFormValue("localListingTitle", listing.title);
      setFormValue("localCity", listing.city);
      setFormValue("localSector", listing.sector);
      setFormValue("localNearest", (listing.nearest || []).join(", "));
      setFormValue("localPrice", listing.price);
      setFormValue("localDeposit", listing.deposit || "");
      setFormValue("localAdvance", listing.advance || "");
      setFormValue("localDealType", listing.dealType);
      setFormValue("localAgent", listing.agent);
      setFormValue("localPhone", listing.phone);
      setFormValue("localPortionType", listing.portionType);
      setFormValue("localBedrooms", listing.bedrooms);
      setFormValue("localBathrooms", listing.bathrooms);
      setFormValue("localKitchens", listing.kitchens);
      setFormValue("localKitchenStyle", listing.kitchenStyle);
      setFormValue("localParkingCapacity", listing.parkingCapacity);
      setFormValue("localGas", listing.gas);
      setChecks("layoutFeatures", listing.layoutFeatures);
      setChecks("waterSupply", listing.waterSupply);
      setChecks("powerFeatures", listing.powerFeatures);
      setChecks("amenities", listing.amenities);
      const coverIndex = Number.isInteger(listing.coverPhotoIndex) ? listing.coverPhotoIndex : 0;
      draftPhotos = (listing.images || []).map((image, index) => ({
        blob: image.blob,
        src: URL.createObjectURL(image.blob),
        caption: image.caption || "",
        isCover: index === coverIndex,
      }));
      renderDraftPhotos();
    }
    if (typeof postDialog.showModal === "function") postDialog.showModal();
    else formStatus.textContent = "This browser does not support the listing form dialog.";
  }

  function listingFromForm(id, currentListing) {
    const photoData = draftPhotos.map(({ blob, caption }) => ({ blob, caption }));
    return {
      id: id || (crypto.randomUUID ? crypto.randomUUID() : `listing-${Date.now()}-${Math.random().toString(16).slice(2)}`),
      isDemo: false,
      purpose: document.getElementById("localPurpose").value,
      type: document.getElementById("localPropertyType").value,
      title: document.getElementById("localListingTitle").value.trim(),
      city: document.getElementById("localCity").value.trim(),
      sector: document.getElementById("localSector").value.trim(),
      nearest: document.getElementById("localNearest").value.split(",").map((item) => item.trim()).filter(Boolean),
      price: Number(document.getElementById("localPrice").value),
      deposit: Number(document.getElementById("localDeposit").value || 0),
      advance: Number(document.getElementById("localAdvance").value || 0),
      dealType: document.getElementById("localDealType").value,
      agent: document.getElementById("localAgent").value.trim(),
      phone: document.getElementById("localPhone").value.trim(),
      portionType: document.getElementById("localPortionType").value,
      bedrooms: Number(document.getElementById("localBedrooms").value || 0),
      bathrooms: Number(document.getElementById("localBathrooms").value || 0),
      kitchens: Number(document.getElementById("localKitchens").value || 0),
      kitchenStyle: document.getElementById("localKitchenStyle").value,
      parkingCapacity: document.getElementById("localParkingCapacity").value.trim(),
      layoutFeatures: checkedValues("layoutFeatures"),
      gas: document.getElementById("localGas").value,
      waterSupply: checkedValues("waterSupply"),
      powerFeatures: checkedValues("powerFeatures"),
      amenities: checkedValues("amenities"),
      images: photoData,
      coverPhotoIndex: Math.max(0, draftPhotos.findIndex((photo) => photo.isCover)),
      createdAt: currentListing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  function valueSection(title, values) {
    const visible = (values || []).filter(Boolean);
    if (!visible.length) return "";
    return `<section class="detail-section"><h3>${escapeHTML(title)}</h3><div class="detail-values">${visible.map((value) => `<span>${escapeHTML(value)}</span>`).join("")}</div></section>`;
  }

  function showListingDetails(listing) {
    releaseUrls(detailObjectUrls);
    const gallery = listing.images?.length
      ? `<div class="detail-gallery">${listing.images.map((image) => `
          <figure>
            <img src="${createObjectUrl(image.blob, detailObjectUrls)}" alt="${escapeHTML(image.caption || listing.title)}">
            ${image.caption ? `<figcaption>${escapeHTML(image.caption)}</figcaption>` : ""}
          </figure>`).join("")}</div>`
      : '<div class="detail-gallery"><div class="app-cover-placeholder" aria-label="No property photos uploaded">No photos</div></div>';
    const layout = [
      listing.portionType,
      Number(listing.bedrooms) ? `${listing.bedrooms} bedrooms` : "",
      Number(listing.bathrooms) ? `${listing.bathrooms} bathrooms` : "",
      Number(listing.kitchens) ? `${listing.kitchens} ${listing.kitchenStyle || ""} kitchen(s)` : "",
      ...(listing.layoutFeatures || []),
      listing.parkingCapacity,
    ].filter(Boolean);
    const nearest = listing.nearest?.length ? listing.nearest : ["No landmarks added"];
    const rentPayments = listing.purpose === "Rent"
      ? [
        Number(listing.deposit) > 0 ? `Security deposit: ${formatPrice(listing.deposit, "Sale")}` : "",
        Number(listing.advance) > 0 ? `Advance: ${formatPrice(listing.advance, "Sale")}` : "",
      ]
      : [];
    const phone = normalizePhone(listing.phone);
    const html = `
      ${gallery}
      <div class="detail-content">
        <p class="detail-price">${escapeHTML(formatPrice(listing.price, listing.purpose))}</p>
        <h2>${escapeHTML(listing.title)}</h2>
        <p class="app-listing-location">${escapeHTML(listing.sector)} · ${escapeHTML(listing.city || "Islamabad")} · ${escapeHTML(listing.type)}</p>
        ${listing.isDemo ? '<p class="storage-warning">Demo example only. Confirm current availability, price, and details with the agent.</p>' : ""}
        ${valueSection("Nearest area / landmarks", nearest)}
        ${valueSection("Portion & layout", layout)}
        ${valueSection("Rent terms", rentPayments)}
        ${valueSection("Utilities & water", [listing.gas && listing.gas !== "Not specified" ? `Gas: ${listing.gas}` : "", ...(listing.waterSupply || []), ...(listing.powerFeatures || [])])}
        ${valueSection("Amenities", listing.amenities)}
        ${valueSection("Deal & contact", [listing.dealType ? `Deal: ${listing.dealType}` : "", listing.agent ? `Agent: ${listing.agent}` : ""])}
        <div class="detail-actions">
          <a href="tel:+${phone}">Call ${escapeHTML(listing.agent || "agent")}</a>
          <a href="${makeWhatsAppUrl(listing.phone, listing.title)}" target="_blank" rel="noopener noreferrer">WhatsApp inquiry</a>
        </div>
      </div>`;
    document.getElementById("listingDetailContent").innerHTML = html;
    if (typeof detailDialog.showModal === "function") detailDialog.showModal();
  }

  document.querySelectorAll("[data-open-post-ad]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      openPostDialog();
    });
  });

  document.querySelectorAll("[data-close-post-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      if (postDialog.open) postDialog.close();
    });
  });
  postDialog.addEventListener("close", resetPostForm);

  document.querySelectorAll("[data-close-detail-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      if (detailDialog.open) detailDialog.close();
    });
  });
  detailDialog.addEventListener("close", () => {
    releaseUrls(detailObjectUrls);
    document.getElementById("listingDetailContent").replaceChildren();
  });

  photoInput.addEventListener("change", () => {
    addPhotoFiles([...photoInput.files]);
    photoInput.value = "";
  });
  ["dragenter", "dragover"].forEach((eventName) => photoDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    photoDropzone.classList.add("is-dragging");
  }));
  ["dragleave", "drop"].forEach((eventName) => photoDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    photoDropzone.classList.remove("is-dragging");
  }));
  photoDropzone.addEventListener("drop", (event) => addPhotoFiles([...event.dataTransfer.files]));

  photoPreviewList.addEventListener("input", (event) => {
    const index = Number(event.target.dataset.photoCaption);
    if (Number.isInteger(index) && draftPhotos[index]) draftPhotos[index].caption = event.target.value;
  });
  photoPreviewList.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const index = Number(button.dataset.photoRemove ?? button.dataset.photoCover ?? button.dataset.photoMove);
    if (!Number.isInteger(index)) return;
    draftPhotos.forEach((photo, photoIndex) => {
      const caption = photoPreviewList.querySelector(`[data-photo-caption="${photoIndex}"]`);
      if (caption) photo.caption = caption.value;
    });
    if (button.hasAttribute("data-photo-remove")) {
      URL.revokeObjectURL(draftPhotos[index].src);
      const wasCover = draftPhotos[index].isCover;
      draftPhotos.splice(index, 1);
      if (wasCover && draftPhotos.length) draftPhotos[0].isCover = true;
    } else if (button.hasAttribute("data-photo-cover")) {
      draftPhotos.forEach((photo, photoIndex) => { photo.isCover = photoIndex === index; });
    } else if (button.hasAttribute("data-photo-move")) {
      const next = index + Number(button.dataset.direction);
      if (next < 0 || next >= draftPhotos.length) return;
      [draftPhotos[index], draftPhotos[next]] = [draftPhotos[next], draftPhotos[index]];
    }
    renderDraftPhotos();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    formStatus.textContent = "Saving this listing on your device…";
    try {
      const id = document.getElementById("localListingId").value;
      const currentListing = id ? listings.find((listing) => listing.id === id) : null;
      const listing = listingFromForm(id, currentListing);
      await saveListing(listing);
      listings = await readAllListings();
      postDialog.close();
      document.getElementById("localInventorySearch").value = "";
      document.getElementById("localInventorySector").value = "all";
      document.getElementById("localInventoryType").value = "all";
      selectedQuickFilter = "all";
      document.querySelectorAll("[data-inventory-filter]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.inventoryFilter === "all"));
      });
      renderInventory();
    } catch (error) {
      formStatus.textContent = error.message || "The listing could not be saved in this browser.";
    } finally {
      saveButton.disabled = false;
    }
  });

  grid.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const detailId = button.dataset.viewListing;
    if (detailId) {
      const listing = listings.find((item) => item.id === detailId);
      if (listing) showListingDetails(listing);
      return;
    }
    const editId = button.dataset.editListing;
    if (editId) {
      const listing = listings.find((item) => item.id === editId && !item.isDemo);
      if (listing) openPostDialog(listing);
      return;
    }
    const deleteId = button.dataset.deleteListing;
    if (deleteId) {
      const listing = listings.find((item) => item.id === deleteId && !item.isDemo);
      if (!listing || !window.confirm(`Delete "${listing.title}" and its saved photos from this browser?`)) return;
      try {
        await removeListing(deleteId);
        listings = await readAllListings();
        renderInventory();
      } catch (error) {
        window.alert(error.message || "The listing could not be deleted.");
      }
    }
  });

  document.querySelectorAll("[data-inventory-filter]").forEach((button) => {
    button.addEventListener("click", () => setQuickFilter(button.dataset.inventoryFilter));
  });
  document.querySelectorAll("[data-inventory-tab]").forEach((link) => {
    link.addEventListener("click", () => {
      setQuickFilter(link.dataset.inventoryTab);
      document.getElementById("inventory-app").scrollIntoView({ behavior: "smooth" });
    });
  });
  document.querySelectorAll(".search-tab[data-search-purpose]").forEach((button) => {
    button.addEventListener("click", () => {
      setQuickFilter(button.dataset.searchPurpose);
      document.getElementById("inventory-app").scrollIntoView({ behavior: "smooth" });
    });
  });
  ["localInventorySearch", "localInventorySector", "localInventoryType"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderInventory);
    document.getElementById(id).addEventListener("change", renderInventory);
  });

  document.getElementById("clearDemoListings").addEventListener("click", async () => {
    if (!window.confirm("Remove only the sample demo listings? Your own saved listings will remain.")) return;
    try {
      await runTransaction(["listings"], "readwrite", (transaction) => {
        const store = transaction.objectStore("listings");
        const request = store.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          if (cursor.value.isDemo) cursor.delete();
          cursor.continue();
        };
      });
      listings = await readAllListings();
      renderInventory();
    } catch (error) {
      window.alert(error.message || "Demo listings could not be removed.");
    }
  });

  async function initializeInventory() {
    try {
      await seedDemoListingsOnce();
      listings = await readAllListings();
      renderInventory();
    } catch (error) {
      grid.innerHTML = `<p class="inventory-empty">${escapeHTML(error.message || "Inventory storage could not be opened.")}</p>`;
    }
  }

  initializeInventory();
})();
