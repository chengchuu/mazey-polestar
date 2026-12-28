import {
  getQueryParam, isValidUrl, convertCamelToUnder,
} from "mazey";

export const getQueryParamUltimate = param => {
  const underParam = convertCamelToUnder(param);
  return getQueryParam(param) || getQueryParam(underParam);
};

export const stripHtmlTags = str => {
  // Leave plain text like List<T> alone. Parse HTML in an inert fragment.
  if (!/<\/[a-z][\w:-]*\s*>|<[a-z][^<>]*\/>|<(?:br|hr|img)\b/i.test(str)) return str;
  const template = document.createElement("template");
  template.innerHTML = str;
  return template.content.textContent;
};

export const isValidAnyUrl = url => {
  return isValidUrl(url);
};

export const isValidENCode = str => {
  return /^[a-zA-Z]+$/g.test(str);
};

export const getStringLength = str => {
  return Array.from(str || "").length;
};
