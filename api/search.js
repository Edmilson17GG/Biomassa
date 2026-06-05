const TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const DETAILS_URL = "https://places.googleapis.com/v1/places";

const TEXT_SEARCH_FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "nextPageToken"
].join(",");

const DETAIL_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "rating",
  "userRatingCount",
  "googleMapsUri"
].join(",");

const DEFAULT_KEYWORDS = [
  "produção de pellets",
  "pellets de madeira",
  "fábrica de pellets",
  "biomassa",
  "fornecedor de biomassa",
  "briquetes de madeira",
  "biocombustíveis sólidos",
  "granulados de madeira",
  "lenha industrial"
];

const DEFAULT_REGIONS = [
  "Lisboa", "Porto", "Braga", "Aveiro", "Coimbra", "Leiria",
  "Viseu", "Guarda", "Castelo Branco", "Santarém", "Setúbal",
  "Évora", "Beja", "Faro", "Viana do Castelo", "Vila Real",
  "Bragança", "Portalegre", "Açores", "Madeira"
];

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function splitList(value, fallback) {
  if (!value || typeof value !== "string") return fallback;
  const items = value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length ? items : fallback;
}

function displayName(place) {
  return place?.displayName?.text || "";
}

async function googleJson(url, { method = "GET", body, fieldMask }) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_PLACES_API_KEY is missing on the server.");
  }

  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": fieldMask
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    const message = data?.error?.message || text || `Google API HTTP ${response.status}`;
    throw new Error(message);
  }

  return data;
}

async function textSearch(query, pageToken) {
  return googleJson(TEXT_SEARCH_URL, {
    method: "POST",
    fieldMask: TEXT_SEARCH_FIELDS,
    body: {
      textQuery: query,
      languageCode: "pt",
      regionCode: "PT",
      pageSize: 20,
      ...(pageToken ? { pageToken } : {})
    }
  });
}

async function placeDetails(placeId) {
  return googleJson(`${DETAILS_URL}/${placeId}`, {
    fieldMask: DETAIL_FIELDS
  });
}

function classifyBusiness(place, keyword) {
  const haystack = `${displayName(place)} ${place.formattedAddress || ""} ${keyword}`.toLowerCase();
  if (haystack.includes("pellet")) return "pellets";
  if (haystack.includes("biomassa")) return "biomassa";
  if (haystack.includes("briquete")) return "briquetes";
  if (haystack.includes("lenha")) return "lenha";
  if (haystack.includes("madeira") || haystack.includes("serração")) return "madeira";
  return "energia/biocombustivel";
}

function relevanceScore(place, keyword) {
  const name = displayName(place).toLowerCase();
  const address = (place.formattedAddress || "").toLowerCase();
  const reviews = Number(place.userRatingCount || 0);
  let score = 0;

  for (const token of ["pellet", "biomassa", "briquete", "biocombust", "madeira", "lenha"]) {
    if (name.includes(token)) score += 6;
    else if (address.includes(token)) score += 2;
    else if (keyword.toLowerCase().includes(token)) score += 2;
  }

  if (place.websiteUri) score += 1;
  if (reviews > 0) score += Math.min(3, Math.ceil(reviews / 10));
  return score;
}

function toLead(place, region, keyword) {
  const phone = place.nationalPhoneNumber || place.internationalPhoneNumber || "";
  return {
    empresa: displayName(place),
    telefone: phone,
    site_web: place.websiteUri ? "SIM" : "NAO",
    website: place.websiteUri || "",
    nota_google: place.rating || "",
    avaliacoes: place.userRatingCount || 0,
    morada: place.formattedAddress || "",
    regiao: region,
    keyword,
    categoria: classifyBusiness(place, keyword),
    score: relevanceScore(place, keyword),
    url_maps: place.googleMapsUri || "",
    place_id: place.id || "",
    status: "A contactar",
    notas: "",
    mensagem: ""
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { ok: false, error: "Method not allowed" });
  }

  try {
    const body = req.body || {};
    const keywords = splitList(body.keywords, DEFAULT_KEYWORDS);
    const regions = splitList(body.regions, DEFAULT_REGIONS);
    const objective = Math.max(1, Math.min(Number(body.objective || 100), 500));
    const pages = Math.max(1, Math.min(Number(body.pages || 1), 3));
    const requirePhone = body.requirePhone !== false;

    const byPlaceId = new Map();

    outer:
    for (const region of regions) {
      for (const keyword of keywords) {
        let pageToken = "";
        for (let page = 0; page < pages; page += 1) {
          if (pageToken) await new Promise((resolve) => setTimeout(resolve, 2000));
          const search = await textSearch(`${keyword} ${region} Portugal`, pageToken);
          const places = search.places || [];

          for (const place of places) {
            if (!place.id || byPlaceId.has(place.id)) continue;

            const detail = await placeDetails(place.id);
            const lead = toLead(detail, region, keyword);
            if (requirePhone && !lead.telefone) continue;

            byPlaceId.set(place.id, lead);
            if (byPlaceId.size >= objective) break outer;

            await new Promise((resolve) => setTimeout(resolve, 150));
          }

          pageToken = search.nextPageToken || "";
          if (!pageToken) break;
        }
      }
    }

    const leads = Array.from(byPlaceId.values()).sort((a, b) => b.score - a.score);
    return json(res, 200, {
      ok: true,
      count: leads.length,
      leads
    });
  } catch (error) {
    return json(res, 500, {
      ok: false,
      error: error.message || String(error)
    });
  }
}

export const config = {
  maxDuration: 60
};
