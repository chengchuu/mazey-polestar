import React, { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Provider, useDispatch, useSelector } from "react-redux";
import { CopyToClipboard } from "react-copy-to-clipboard";
import QRCodeStyling from "qr-code-styling";
import { QRCodeFavBase64 } from "./images";
import {
  escapeHTML, genCustomConsole, getQueryParam, loadScript,
  mTrim, updateQueryParam, genHashCode, isValidHttpUrl,
  getBrowserInfo,
} from "mazey";
import {
  getQueryParamUltimate, stripHtmlTags, isValidAnyUrl, isValidENCode,
  getStringLength,
} from "./utils";
import { linkBaseUrl, useGenerateShortLinkMutation } from "./linkApi";
import createLinkStore from "./store";
import { linkActions, selectLinkState } from "./linkSlice";

const Tiny = () => {
  const isDebug = getQueryParam("debug") === "on";
  const TinyCon = genCustomConsole("[Link]", { showDate: true, enabled: isDebug });
  const foreignBaseUrl = window.LINK_FOREIGN_BASE_URL || window.TINY_FOREIGN_BASE_URL || "";
  const libBaseUrl = "//i.mazey.net/lib";
  const defaultTinyTitle = "备用链接";
  const dispatch = useDispatch();
  const [ generateShortLink ] = useGenerateShortLinkMutation();
  const {
    oriLink: stateOriLink,
    tinyLink: stateTinyLink,
    queryMsg, copied, showQRCode, loadedLayer,
    backupTinyLinks,
  } = useSelector(selectLinkState);
  const ref = useRef(null);
  const requestId = useRef(0);

  useEffect(() => {
    TinyCon.log("Start");
    try {
      localStorage.setItem("mazey_loaded_tiny", "1");
    } catch (error) {
      TinyCon.error(error);
    }
    const queryMessage = getQueryParam("msg");
    if (queryMessage) {
      dispatch(linkActions.setTinyLink(queryMessage));
      dispatch(linkActions.setQueryMsg(queryMessage));
    }
    (async () => {
      if (!(window.$ || window.jQuery)) {
        await loadScript(`${libBaseUrl}/jquery/2.1.1/jquery.min.js`);
      }
      await loadScript(`${libBaseUrl}/layer/layer.js`);
      const { layer } = window;
      if (!layer || ![ "confirm", "load", "close", "msg" ].every(name => typeof layer[name] === "function")) {
        TinyCon.error("Layer did not initialize");
        return;
      }
      dispatch(linkActions.setLoadedLayer(true));
      if (queryMessage && requestId.current === 0) msg("消息接收成功");
    })().catch(error => TinyCon.error(error));
  }, []);

  const msg = content => {
    if (window.layer && typeof window.layer.msg === "function") {
      window.layer.msg(content, { time: 2 * 1000 });
    }
  };

  const getTinyLink = (oriLink, baseUrl) => {
    const oneTime = getQueryParam("onetime") || getQueryParamUltimate("oneTime");
    return generateShortLink({
      oriLink,
      baseUrl,
      oneTime: oneTime === "on" || oneTime === "1",
    }).unwrap().then(link => {
      TinyCon.log("Link", link);
      return link;
    });
  };

  const confirmInput = (prompt, value) => {
    if (!loadedLayer) return window.confirm(`${prompt}\n${value}`);
    return new Promise(resolve => {
      const cancel = () => resolve(false);
      window.layer.confirm(`${prompt}<br />${escapeHTML(value)}`, {
        title: "提示",
        btn: [ "确认", "取消" ],
        cancel,
      }, index => {
        resolve(true);
        window.layer.close(index);
      }, cancel);
    });
  };

  const fetchShortLink = async () => {
    TinyCon.log(`Ori Link ${stateOriLink}`);
    let realOriLink = "";
    const trimOriLink = mTrim(stateOriLink);
    const suppleHttp = `http://${trimOriLink}`;
    if (trimOriLink === "") {
      msg("不能为空");
      return;
    } else if (isValidAnyUrl(trimOriLink)) {
      realOriLink = trimOriLink;
    } else if (trimOriLink.length <= 4 && isValidENCode(trimOriLink)) {
      const link = `https:${linkBaseUrl}/t/${trimOriLink.toLowerCase()}`;
      if (await confirmInput("检测到输入短字符，将跳转至：", link)) window.open(link);
      return;
    } else if (isValidHttpUrl(suppleHttp)) {
      realOriLink = suppleHttp;
    } else {
      const text = stripHtmlTags(trimOriLink);
      const isTag = text !== trimOriLink;
      if (!text) {
        msg("不能为空");
        return;
      }
      if (!await confirmInput(`检测到输入${isTag ? "标签" : "文字"}，将通过短链传递：`, text)) return;
      realOriLink = updateQueryParam(location.href, "msg", text);
    }
    if (typeof realOriLink === "string" && realOriLink.includes(" ")) {
      TinyCon.log("Link Before Trim", realOriLink);
      realOriLink = mTrim(realOriLink);
    }
    if (getStringLength(realOriLink) > 500) {
      msg("链接过长，请输入小于 500 字符的链接");
      return;
    }
    TinyCon.log("Ultimate", realOriLink);
    const id = ++requestId.current;
    dispatch(linkActions.setOriLink(realOriLink));
    dispatch(linkActions.setTinyLink(""));
    dispatch(linkActions.setCopied(false));
    dispatch(linkActions.setBackupTinyLinks([]));
    dispatch(linkActions.setShowQRCode(false));
    const loading = loadedLayer && window.layer.load(1);
    try {
      const tinyLink = await getTinyLink(realOriLink);
      if (id !== requestId.current) return;
      if (!isValidHttpUrl(tinyLink)) {
        msg("网络错误");
        return;
      }
      dispatch(linkActions.setTinyLink(tinyLink));
      msg("成功");
    } catch (err) {
      if (id === requestId.current) msg("网络错误");
      TinyCon.error(err);
      return;
    } finally {
      if (loadedLayer) window.layer.close(loading);
    }
    // QRCode
    if (typeof realOriLink === "string" && realOriLink.includes("http")) {
      dispatch(linkActions.setShowQRCode(true));
      setTimeout(() => {
        if (id === requestId.current) convertUrlStringToQRCode(realOriLink);
      }, 200);
    }
    // Backup
    const bakLinks = [];
    if (foreignBaseUrl) {
      getTinyLink(realOriLink, foreignBaseUrl).then(link => {
        if (id === requestId.current && isValidHttpUrl(link)) {
          bakLinks.push({
            title: defaultTinyTitle,
            link,
            area: "全球",
            copied: false,
          });
          dispatch(linkActions.setBackupTinyLinks([ ...bakLinks ]));
          TinyCon.log("backupTinyLinks (next)", bakLinks);
        }
      }).catch(err => {
        TinyCon.error(err);
      });
    }
  };

  const inputChange = ({ target: { value: inputOriLink } }) => {
    dispatch(linkActions.setOriLink(inputOriLink));
  };

  const handleKeyDown = event => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      fetchShortLink();
    }
  };

  const convertUrlStringToQRCode = url => {
    TinyCon.log("convertUrlStringToQRCode", url);
    if (!ref.current) {
      return;
    }
    ref.current.replaceChildren();
    const qrCodeParams = {
      width: 200,
      height: 200,
      data: url,
      dotsOptions: {
        color: "#111111",
        type: "square",
      },
      backgroundOptions: {
        color: "#ffffff",
      },
    };
    const { system } = getBrowserInfo();
    if (system !== "ios") {
      Object.assign(qrCodeParams, {
        image: QRCodeFavBase64,
        imageOptions: {
          saveAsBlob: false,
          margin: 0,
        },
      });
    }
    const qrCode = new QRCodeStyling(qrCodeParams);
    qrCode.append(ref.current);
  };

  return (
    <div className='tiny-box'>
      <div className='generate'>
        <input value={stateOriLink}
          onChange={inputChange}
          onKeyDown={handleKeyDown}
          placeholder={queryMsg ? "消息接收成功，复制下面的文字，或者在此输入长链接或短文字" : "请输入长链接"}
          autoFocus={!queryMsg}
        />
        <button type='button' onClick={fetchShortLink}>生成</button>
      </div>
      <div className='result-show'>
        {/* Short Link */}
        {
          stateTinyLink && <input value={stateTinyLink} placeholder='请复制短链接' onChange={() => {}} autoFocus={!!queryMsg} />
        }
        {/* Copy Button */}
        {
          stateTinyLink
            ? <CopyToClipboard text={stateTinyLink} onCopy={(_, success) => dispatch(linkActions.setCopied(success))}>
              <button type="button">复制</button>
            </CopyToClipboard>
            : ""
        }
        {/* Hint */}
        {
          copied ? <span className='copied'>已复制</span> : ""
        }
        {
          !stateTinyLink ? <span className='placeholder'>生成的短链接~</span> : ""
        }
      </div>
      {
        backupTinyLinks.map((tiny, index) => (
          <div className='generated-result is-backup' key={`${index}-${genHashCode(tiny.link)}`}>
            <span>{tiny.title} {index + 1}「{tiny.area}」：</span>
            <a href={tiny.link} target='_blank' title='备用链接'>{tiny.link}</a>
            <CopyToClipboard text={tiny.link}
              onCopy={(_, success) => dispatch(linkActions.setBackupTinyCopied({ index, copied: success }))}>
              <button type="button">复制</button>
            </CopyToClipboard>
            {
              tiny.copied ? <span className='copied'>已复制</span> : ""
            }
          </div>
        ))
      }
      {
        showQRCode
          ? <div className='generated-result is-qr'>
            <div className='qr-code' id='qr-code' ref={ref}></div>
          </div>
          : ""
      }
    </div>
  );
};

// Example: TinyInit('#tiny-box', { isGrayBackground: true });
const TinyInit = (selector = "", options = {
  isGrayBackground: false,
}) => {
  if (!selector) {
    return;
  }
  const { isGrayBackground } = options;
  const container = document.querySelector(selector);
  if (container) {
    const root = createRoot(container);
    const store = createLinkStore();
    root.render(
      <Provider store={store}>
        <Tiny />
      </Provider>,
    );
    if (isGrayBackground) {
      container.style.backgroundColor = "#eee";
      container.style.borderRadius = "4px";
    }
  }
};

// Legacy Initialization for Tiny Box
TinyInit("#tiny-box", { isGrayBackground: true });
window.TINY_INIT = TinyInit;

// Current Initialization
window.LINK_INIT = TinyInit;
