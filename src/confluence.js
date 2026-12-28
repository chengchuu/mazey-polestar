/* eslint-disable no-undef */
import { formatDate, getCookie, isNonEmptyArray, genCustomConsole, setImgWidHeiBySrc } from "mazey";
import { toBase64 } from "./helpers/to-base64";

const realjQuery = window.jQuery || window.$;
const ConCon = genCustomConsole("[Confluence]", { enabled: false });

ConCon.log("loaded");
if (realjQuery) {
  const $ = realjQuery;
  $(".wiki-content>p>br").hide();
  $(".wiki-content td.confluenceTd>a").after("<br />");
  $(".entry-content td>a").after("<br />");
  let userName, zhUserName;
  let enUserName;
  try {
    enUserName = getCookie("username") || "unknown";
  } catch (error) {
    ConCon.log("Cookie access unavailable", error);
  }
  const zhUserNameDom = $("#user-menu-link");
  if (zhUserNameDom.length) {
    zhUserName = zhUserNameDom.attr("title");
  }
  if (zhUserName) {
    userName = `${zhUserName}/${enUserName}`;
  } else {
    userName = enUserName;
  }
  let pageTitle = document.title;
  if (typeof pageTitle === "string" && pageTitle.length) {
    const titleArr = pageTitle.split("-");
    if (isNonEmptyArray(titleArr)) {
      pageTitle = titleArr[0];
    }
  }
  const settings = {
    url: decodeURIComponent("https%3A%2F%2Fi.mazey.net%2Fserver%2Flog%2Fbsixtyfour"),
    method: "POST",
    timeout: 0,
    headers: {
      "Content-Type": "application/json",
    },
    data: JSON.stringify({
      log_type: "confluence",
      content: toBase64(`「${userName}」visited「[${pageTitle}](${location.href})」at「${formatDate(new Date(), "yyyy-MM-dd hh:mm:ss")}」v02`),
    }),
  };
  if (enUserName) {
    $.ajax(settings).done(function (response) {
      ConCon.log(response);
    });
  }
  // Split only text nodes so marker-like URLs, attributes and event listeners survive.
  function replaceMarker (root, marker, createElement, firstOnly = false) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const index = node.data.indexOf(marker);
      if (index < 0 || node.parentElement.closest("script, style, textarea")) continue;
      const rest = node.splitText(index);
      rest.deleteData(0, marker.length);
      rest.parentNode.insertBefore(createElement(), rest);
      if (firstOnly) return;
    }
  }
  function addIconToA (selector = ".wiki-content") {
    $(`${selector} a:contains('#date-')`).each(function () {
      replaceMarker(this, "#date-", () => {
        const icon = document.createElement("img");
        icon.src = decodeURIComponent("https%3A%2F%2Fi.mazey.net%2Fuploads%2F2023%2F04%2Fdate-blue.png");
        icon.alt = "";
        $(this).css({ alignItems: "center", flexWrap: "wrap" });
        $(icon).css({
          width: "0.8em",
          height: "0.8em",
          marginLeft: "0.2em",
          marginRight: "0.1em",
        });
        return icon;
      }, true);
    });
  }
  addIconToA();
  addIconToA(".entry-content");
  setImgWidHeiBySrc();
  $(window).on("load", function () {
    try {
      setImgWidHeiBySrc();
    } catch (err) {
      ConCon.log("setImgWidthHeight error", err);
    }
  });
  function createLineBreak () {
    const br = document.createElement("br");
    br.style.display = "inline";
    return br;
  }
  function replaceBrWithLineBreak (className) {
    if (!$("." + className).length) {
      return;
    }
    $("." + className + " table td:contains('Br')").each(function () {
      if (/Browser|Break|Brave/.test(this.textContent)) return;
      replaceMarker(this, "Br", createLineBreak);
    });
    $("." + className + " table td:contains('BRR')").each(function () {
      replaceMarker(this, "BRR", createLineBreak);
    });
  }
  replaceBrWithLineBreak("wiki-content");
  replaceBrWithLineBreak("entry-content");
}
