import { StatusBar } from 'expo-status-bar';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Network from 'expo-network';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import WebView from 'react-native-webview';

const DEFAULT_PORTAL_URL = 'https://ardm.netlify.app';

const PRINT_BRIDGE = `
(function () {
  function postMessage(message) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(message));
      }
    } catch (_) {}
  }

  function sendPrint(target) {
    try {
      var doc = target.document;
      var waitForFonts = doc.fonts && doc.fonts.ready
        ? doc.fonts.ready
        : Promise.resolve();
      var images = Array.prototype.slice.call(doc.images || []);
      var waitForImages = Promise.all(
        images.map(function (image) {
          if (image.complete && image.naturalWidth > 0) return Promise.resolve();
          return new Promise(function (resolve) {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', resolve, { once: true });
          });
        })
      );
      Promise.all([waitForFonts, waitForImages]).then(function () {
        setTimeout(function () {
          try {
            var html = '<!doctype html>' + doc.documentElement.outerHTML;
            if (!doc.querySelector('base') && doc.head) {
              var base = doc.createElement('base');
              base.href = doc.baseURI || window.location.href;
              doc.head.insertBefore(base, doc.head.firstChild);
              html = '<!doctype html>' + doc.documentElement.outerHTML;
              base.remove();
            }
            postMessage({ type: 'ardm-native-print', html: html });
          } catch (_) {}
        }, 500);
      });
    } catch (_) {}
  }

  function install(target) {
    if (!target) return;
    try {
      target.print = function () { sendPrint(target); };
    } catch (_) {}
  }

  install(window);

  var originalOpen = window.open;
  window.open = function (url) {
    if (!url || url === '' || url === 'about:blank') {
      var child = originalOpen ? originalOpen.apply(window, arguments) : null;
      install(child);
      return child;
    }
    postMessage({ type: 'ardm-open-page', url: String(url) });
    return null;
  };

  function watchFrame(frame) {
    var applyFrame = function () {
      try { install(frame.contentWindow); } catch (_) {}
    };
    frame.addEventListener('load', applyFrame);
    applyFrame();
  }

  function observeFrames() {
    Array.prototype.forEach.call(document.querySelectorAll('iframe'), watchFrame);
    if (!window.MutationObserver || !document.documentElement) return;
    var frameObserver = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        Array.prototype.forEach.call(mutation.addedNodes, function (node) {
          if (node.nodeType !== 1) return;
          if (node.tagName === 'IFRAME') watchFrame(node);
          if (node.querySelectorAll) {
            Array.prototype.forEach.call(node.querySelectorAll('iframe'), watchFrame);
          }
        });
      });
    });
    frameObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.documentElement) observeFrames();
  else document.addEventListener('DOMContentLoaded', observeFrames, { once: true });

  function sendBlobDownload(anchor, event) {
    var href = anchor.getAttribute('href') || anchor.href || '';
    if (!/^(blob:|data:)/i.test(href)) return false;

    if (event) {
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    }

    function sendBlob(blob) {
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = String(reader.result || '');
        var commaIndex = dataUrl.indexOf(',');
        if (commaIndex < 0) {
          postMessage({ type: 'ardm-download-error', message: 'ফাইলের ডাটা পড়া যায়নি।' });
          return;
        }
        postMessage({
          type: 'ardm-download-data',
          filename: anchor.download || '',
          mimeType: blob.type || 'application/octet-stream',
          data: dataUrl.slice(commaIndex + 1)
        });
      };
      reader.onerror = function () {
        postMessage({ type: 'ardm-download-error', message: 'ফাইলের ডাটা পড়া যায়নি।' });
      };
      reader.readAsDataURL(blob);
    }

    if (/^data:/i.test(href)) {
      try {
        var commaIndex = href.indexOf(',');
        if (commaIndex < 0) throw new Error('ডাউনলোডের ফাইলটি সঠিক নয়।');
        var metadata = href.slice(5, commaIndex);
        var payload = href.slice(commaIndex + 1);
        var mimeType = metadata.split(';')[0] || 'text/plain';
        var blob;
        if (/(?:^|;)base64(?:;|$)/i.test(metadata)) {
          var binary = window.atob(payload);
          var bytes = new Uint8Array(binary.length);
          for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          blob = new Blob([bytes], { type: mimeType });
        } else {
          blob = new Blob([decodeURIComponent(payload)], { type: mimeType });
        }
        sendBlob(blob);
      } catch (error) {
        postMessage({
          type: 'ardm-download-error',
          message: error && error.message ? error.message : 'ফাইলটি ডাউনলোড করা যায়নি।'
        });
      }
      return true;
    }

    pendingBlobDownloads.add(href);
    fetch(href)
      .then(function (response) {
        if (!response.ok) throw new Error('ডাউনলোডের ফাইল পাওয়া যায়নি।');
        return response.blob();
      })
      .then(sendBlob)
      .catch(function (error) {
        postMessage({
          type: 'ardm-download-error',
          message: error && error.message ? error.message : 'ফাইলটি ডাউনলোড করা যায়নি।'
        });
      });
    return true;
  }

  var originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && sendBlobDownload(this, null)) return;
    return originalAnchorClick.apply(this, arguments);
  };

  var pendingBlobDownloads = new Set();
  var originalRevokeObjectURL = URL.revokeObjectURL;
  if (originalRevokeObjectURL) {
    URL.revokeObjectURL = function (url) {
      if (pendingBlobDownloads.has(url)) {
        pendingBlobDownloads.delete(url);
        setTimeout(function () {
          originalRevokeObjectURL.call(URL, url);
        }, 1500);
        return;
      }
      originalRevokeObjectURL.call(URL, url);
    };
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    var anchor = target && target.closest ? target.closest('a[download]') : null;
    if (anchor) sendBlobDownload(anchor, event);
  }, true);
})();
true;
`;

function getPortalConfig() {
  const configuredUrl =
    process.env.EXPO_PUBLIC_STUDENT_PORTAL_URL || DEFAULT_PORTAL_URL;

  try {
    const url = new URL(configuredUrl);
    if (url.protocol !== 'https:') {
      return { error: 'পোর্টাল URL অবশ্যই HTTPS হতে হবে।' };
    }

    return {
      url: url.toString().replace(/\/$/, ''),
      origin: url.origin,
      error: null,
    };
  } catch {
    return {
      error: 'EXPO_PUBLIC_STUDENT_PORTAL_URL-এ একটি সঠিক HTTPS URL দিন।',
    };
  }
}

const portalConfig = getPortalConfig();

function getSafeFilename(suggestedFilename, mimeType = '') {
  let filename = String(suggestedFilename || '').trim();
  try {
    filename = decodeURIComponent(filename);
  } catch {
    // Keep the original name if it contains malformed percent-encoding.
  }
  filename = filename.split(/[?#]/, 1)[0].replace(/[\\/:*?"<>|]/g, '_').trim();

  const extensionByMimeType = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'application/pdf': 'pdf',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'text/csv': 'csv',
    'text/vcard': 'vcf',
  };
  const normalizedMimeType = String(mimeType).split(';')[0].trim().toLowerCase();
  const extension = extensionByMimeType[normalizedMimeType] || 'bin';
  if (!filename) filename = `ardm-${Date.now()}.${extension}`;
  else if (!/\.[a-z0-9]{1,8}$/i.test(filename)) filename = `${filename}.${extension}`;
  else if (normalizedMimeType.startsWith('image/')) {
    const imageExtension = extensionByMimeType[normalizedMimeType];
    if (imageExtension) {
      filename = `${filename.slice(0, filename.lastIndexOf('.'))}.${imageExtension}`;
    }
  }
  return filename;
}

function getMimeType(filename, mimeType) {
  const normalizedMimeType = String(mimeType).split(';')[0].trim().toLowerCase();
  if (normalizedMimeType && normalizedMimeType !== 'application/octet-stream') {
    return normalizedMimeType;
  }

  const extension = filename.split('.').pop()?.toLowerCase();
  const mimeTypeByExtension = {
    csv: 'text/csv',
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    pdf: 'application/pdf',
    png: 'image/png',
    txt: 'text/plain',
    vcf: 'text/vcard',
    webp: 'image/webp',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  return mimeTypeByExtension[extension] || mimeType || 'application/octet-stream';
}

export default function App() {
  const webViewRef = useRef(null);
  const downloadDirectoryRef = useRef(null);
  const lastPrintRef = useRef({ html: '', time: 0 });
  const connectionStatusRef = useRef('checking');
  const offlineTimerRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('checking');
  const [isRetrying, setIsRetrying] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const openExternalUrl = useCallback(async (url) => {
    const supportedUrl = /^(https?:|mailto:|tel:|sms:|whatsapp:|intent:)/i.test(url);
    if (!supportedUrl) {
      Alert.alert('লিংক খোলা যায়নি', 'এই ধরনের লিংক খোলার অনুমতি নেই।');
      return;
    }

    try {
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert(
        'লিংক খোলা যায়নি',
        error?.message || 'এই লিংকটি খোলার জন্য কোনো অ্যাপ পাওয়া যায়নি।',
      );
    }
  }, []);

  const handleNavigationRequest = useCallback(
    (request) => {
      if (!request.url || request.url === 'about:blank') return true;

      try {
        const destination = new URL(request.url);
        if (
          destination.protocol === 'https:' &&
          destination.origin === portalConfig.origin
        ) {
          return true;
        }
      } catch {
        return false;
      }

      if (/^(https?:|mailto:|tel:|sms:|whatsapp:|intent:)/i.test(request.url)) {
        void openExternalUrl(request.url);
      }
      return false;
    },
    [openExternalUrl],
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!canGoBack || !webViewRef.current) return false;
        webViewRef.current.goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [canGoBack]);

  useEffect(() => {
    const applyNetworkState = (state) => {
      const isOffline =
        state.isConnected === false ||
        (state.isInternetReachable === false &&
          state.type !== 'unknown');
      const previousStatus = connectionStatusRef.current;

      if (offlineTimerRef.current) {
        clearTimeout(offlineTimerRef.current);
        offlineTimerRef.current = null;
      }

      if (isOffline) {
        offlineTimerRef.current = setTimeout(() => {
          connectionStatusRef.current = 'offline';
          setConnectionStatus('offline');
        }, 700);
        return;
      }

      connectionStatusRef.current = 'online';
      setConnectionStatus('online');
      if (previousStatus === 'offline') {
        setLoadError('');
        setReloadKey((key) => key + 1);
      }
    };

    Network.getNetworkStateAsync().then(applyNetworkState).catch(() => {});
    const subscription = Network.addNetworkStateListener(applyNetworkState);
    return () => {
      subscription.remove();
      if (offlineTimerRef.current) {
        clearTimeout(offlineTimerRef.current);
      }
    };
  }, []);

  const retryLoading = useCallback(async () => {
    setIsRetrying(true);
    try {
      const state = await Network.getNetworkStateAsync();
      const isOffline =
        state.isConnected === false || state.isInternetReachable === false;
      setConnectionStatus(isOffline ? 'offline' : 'online');
      if (!isOffline) {
        setLoadError('');
        setReloadKey((key) => key + 1);
      }
    } finally {
      setIsRetrying(false);
    }
  }, []);

  const getDownloadDirectory = useCallback(async () => {
    if (downloadDirectoryRef.current) return downloadDirectoryRef.current;

    const storageAccessFramework = FileSystem.StorageAccessFramework;
    if (Platform.OS !== 'android' || !storageAccessFramework) {
      throw new Error('এই ডিভাইসে Downloads ফোল্ডারে সেভ করার সুবিধা নেই।');
    }

    const savedFolderFile = `${FileSystem.documentDirectory}ardm-download-folder-uri.txt`;
    const savedFolderInfo = await FileSystem.getInfoAsync(savedFolderFile);
    if (savedFolderInfo.exists) {
      const savedFolderUri = (await FileSystem.readAsStringAsync(savedFolderFile)).trim();
      if (savedFolderUri) {
        downloadDirectoryRef.current = savedFolderUri;
        return savedFolderUri;
      }
    }

    let parentDirectoryUri = '';
    const savedParentFile = `${FileSystem.documentDirectory}download-directory-uri.txt`;
    const savedParentInfo = await FileSystem.getInfoAsync(savedParentFile);
    if (savedParentInfo.exists) {
      parentDirectoryUri = (await FileSystem.readAsStringAsync(savedParentFile)).trim();
    }

    if (!parentDirectoryUri) {
      const initialDirectoryUri =
        storageAccessFramework.getUriForDirectoryInRoot('Download');
      const permission =
        await storageAccessFramework.requestDirectoryPermissionsAsync(
          initialDirectoryUri,
        );
      if (!permission.granted || !permission.directoryUri) {
        throw new Error('ফাইল সেভ করতে Downloads ফোল্ডারের অনুমতি দিন।');
      }
      parentDirectoryUri = permission.directoryUri;
      await FileSystem.writeAsStringAsync(savedParentFile, parentDirectoryUri);
    }

    const children = await storageAccessFramework.readDirectoryAsync(parentDirectoryUri);
    const existingFolderUri = children.find((uri) => {
      try {
        return decodeURIComponent(uri).replace(/\/+$/, '').toLowerCase().endsWith('/ardm');
      } catch {
        return false;
      }
    });
    const folderUri =
      existingFolderUri ||
      await storageAccessFramework.makeDirectoryAsync(parentDirectoryUri, 'ARDM');

    await FileSystem.writeAsStringAsync(savedFolderFile, folderUri);
    downloadDirectoryRef.current = folderUri;
    return folderUri;
  }, []);

  const saveDownloadedFile = useCallback(async (filename, mimeType, base64Data) => {
    const safeFilename = getSafeFilename(filename, mimeType);
    const safeMimeType = getMimeType(safeFilename, mimeType);

    if (Platform.OS === 'android') {
      if (safeMimeType.startsWith('image/')) {
        const cacheDirectory = FileSystem.cacheDirectory;
        if (!cacheDirectory) throw new Error('ছবিটি সাময়িকভাবে সংরক্ষণ করা যায়নি।');

        const temporaryUri = `${cacheDirectory}${Date.now()}-${safeFilename}`;
        await FileSystem.writeAsStringAsync(temporaryUri, base64Data, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
        if (permission.status !== 'granted') {
          throw new Error('ছবিটি Gallery-তে সেভ করতে Photos permission দিন।');
        }

        const album = await MediaLibrary.getAlbumAsync('ARDM');
        if (album) {
          await MediaLibrary.createAssetAsync(temporaryUri, album);
        } else {
          const asset = await MediaLibrary.createAssetAsync(temporaryUri);
          await MediaLibrary.createAlbumAsync('ARDM', asset, false);
        }
        ToastAndroid.show('ছবি Gallery-র ARDM album-এ সেভ হয়েছে', ToastAndroid.SHORT);
        return;
      }

      const storageAccessFramework = FileSystem.StorageAccessFramework;
      const directoryUri = await getDownloadDirectory();
      const extensionIndex = safeFilename.lastIndexOf('.');
      const nameWithoutExtension =
        extensionIndex > 0 ? safeFilename.slice(0, extensionIndex) : safeFilename;
      const fileUri = await storageAccessFramework.createFileAsync(
        directoryUri,
        nameWithoutExtension,
        safeMimeType,
      );
      await FileSystem.writeAsStringAsync(fileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      ToastAndroid.show(`সেভ হয়েছে: ${safeFilename}`, ToastAndroid.SHORT);
      return;
    }

    const baseDirectory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!baseDirectory) throw new Error('ফাইল সংরক্ষণের জায়গা পাওয়া যায়নি।');
    const targetUri = `${baseDirectory}${safeFilename}`;
    await FileSystem.writeAsStringAsync(targetUri, base64Data, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('এই ডিভাইসে ফাইল সংরক্ষণ/শেয়ার করার সুবিধা নেই।');
    }
    await Sharing.shareAsync(targetUri, {
      dialogTitle: 'ফাইল সংরক্ষণ করুন',
      mimeType: safeMimeType,
    });
  }, [getDownloadDirectory]);

  const handleWebMessage = useCallback(async (event) => {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (message?.type === 'ardm-open-page' && typeof message.url === 'string') {
      let destination;
      try {
        destination = new URL(message.url, portalConfig.url);
      } catch {
        Alert.alert('লিংক খোলা যায়নি', 'লিংকটি সঠিক নয়।');
        return;
      }

      if (
        destination.protocol === 'https:' &&
        destination.origin === portalConfig.origin
      ) {
        webViewRef.current?.injectJavaScript(
          `window.location.href = ${JSON.stringify(destination.href)}; true;`,
        );
      } else {
        void openExternalUrl(destination.href);
      }
      return;
    }

    if (message?.type === 'ardm-download-error') {
      Alert.alert(
        'ডাউনলোড ব্যর্থ',
        message.message || 'ফাইলটি ডাউনলোড করা যায়নি।',
      );
      return;
    }

    if (
      message?.type === 'ardm-download-data' &&
      typeof message.data === 'string'
    ) {
      try {
        await saveDownloadedFile(
          message.filename,
          String(message.mimeType || 'application/octet-stream'),
          message.data,
        );
      } catch (error) {
        Alert.alert(
          'ডাউনলোড ব্যর্থ',
          error?.message || 'ছবিটি সংরক্ষণ করা যায়নি।',
        );
      }
      return;
    }

    if (message?.type !== 'ardm-native-print' || typeof message.html !== 'string') {
      return;
    }

    const now = Date.now();
    if (
      lastPrintRef.current.html === message.html &&
      now - lastPrintRef.current.time < 1200
    ) {
      return;
    }
    lastPrintRef.current = { html: message.html, time: now };

    try {
      await Print.printAsync({ html: message.html });
    } catch (error) {
      Alert.alert(
        'প্রিন্ট করা যায়নি',
        error?.message || 'ডিভাইসে প্রিন্ট সুবিধা পাওয়া যাচ্ছে না।',
      );
    }
  }, [openExternalUrl, saveDownloadedFile]);

  const handleFileDownload = useCallback(async (event) => {
    const downloadUrl =
      event?.nativeEvent?.downloadUrl || event?.nativeEvent?.uri;
    if (!downloadUrl) return;

    try {
      const suggestedFilename = getSafeFilename(
        event?.nativeEvent?.suggestedFilename || downloadUrl.split('/').pop(),
        event?.nativeEvent?.mimeType,
      );
      const baseDirectory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (!baseDirectory) throw new Error('ফাইল সংরক্ষণের জায়গা পাওয়া যায়নি।');
      const targetUri = `${baseDirectory}${suggestedFilename}`;
      const result = await FileSystem.downloadAsync(downloadUrl, targetUri);
      if (result.status < 200 || result.status >= 300) {
        throw new Error(`ফাইল ডাউনলোড হয়নি (HTTP ${result.status})।`);
      }
      const base64Data = await FileSystem.readAsStringAsync(result.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await saveDownloadedFile(
        suggestedFilename,
        String(event?.nativeEvent?.mimeType || result.mimeType || ''),
        base64Data,
      );
    } catch (error) {
      Alert.alert(
        'ডাউনলোড ব্যর্থ',
        error?.message || 'ফাইলটি ডাউনলোড করা যায়নি।',
      );
    }
  }, [saveDownloadedFile]);

  const showLoadError = (event) => {
    const description = String(
      event?.nativeEvent?.description || '',
    ).toUpperCase();
    if (
      description.includes('ERR_INTERNET_DISCONNECTED') ||
      description.includes('ERR_NETWORK_CHANGED') ||
      description.includes('NET::ERR')
    ) {
      connectionStatusRef.current = 'offline';
      setConnectionStatus('offline');
      return;
    }
    setLoadError(
      event?.nativeEvent?.description ||
        'পোর্টাল লোড করতে সমস্যা হয়েছে।',
    );
  };

  return (
    <View style={styles.safeArea}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" />
        {portalConfig.error ? (
          <ErrorScreen message={portalConfig.error} />
        ) : connectionStatus === 'offline' ? (
          <OfflineScreen onRetry={retryLoading} isRetrying={isRetrying} />
        ) : (
          <View style={styles.container}>
            <WebView
              key={reloadKey}
              ref={webViewRef}
              source={{ uri: portalConfig.url }}
              style={styles.webView}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              cacheEnabled
              allowsBackForwardNavigationGestures
              pullToRefreshEnabled
              setSupportMultipleWindows={false}
              injectedJavaScriptBeforeContentLoaded={PRINT_BRIDGE}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
              javaScriptCanOpenWindowsAutomatically
              onShouldStartLoadWithRequest={handleNavigationRequest}
              onMessage={handleWebMessage}
              onNavigationStateChange={(state) => setCanGoBack(state.canGoBack)}
              onFileDownload={handleFileDownload}
              onLoadStart={() => setLoadError('')}
              onError={showLoadError}
              onHttpError={(event) => {
                if (
                  event.nativeEvent.isTopFrame !== false &&
                  event.nativeEvent.statusCode >= 400
                ) {
                  showLoadError(event);
                }
              }}
            />
            {loadError ? (
              <ErrorScreen message={loadError} onRetry={retryLoading} />
            ) : null}
          </View>
        )}
    </View>
  );
}

function ErrorScreen({ message, onRetry }) {
  return (
    <View style={styles.errorScreen}>
      <Text style={styles.errorTitle}>পোর্টালে সংযোগ করা যাচ্ছে না</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [
            styles.retryButton,
            pressed && styles.retryButtonPressed,
          ]}
        >
          <Text style={styles.retryText}>আবার চেষ্টা করুন</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function OfflineScreen({ onRetry, isRetrying }) {
  return (
    <View style={styles.offlineScreen}>
      <View style={styles.offlineBrandMark}>
        <Text style={styles.offlineBrandMarkText}>আ</Text>
      </View>
      <View style={styles.offlineContent}>
        <Text style={styles.offlineTitle}>ইন্টারনেট সংযোগ নেই</Text>
        <Text style={styles.offlineMessage}>
          পোর্টাল ব্যবহার করতে ইন্টারনেট প্রয়োজন।
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isRetrying}
          onPress={onRetry}
          style={[styles.offlineRetryButton, isRetrying && styles.disabled]}
        >
          {isRetrying ? (
            <ActivityIndicator color={COLORS.navy} />
          ) : (
            <Text style={styles.offlineRetryText}>আবার চেষ্টা করুন</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const COLORS = {
  navy: '#060D1F',
  green: '#0E3B2E',
  gold: '#D4A843',
  text: '#172033',
  muted: '#64748B',
  background: '#F0F4FF',
  white: '#FFFFFF',
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: { flex: 1, backgroundColor: COLORS.background },
  webView: { flex: 1, backgroundColor: COLORS.background },
  errorScreen: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: COLORS.background,
  },
  errorTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorMessage: {
    marginTop: 10,
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 24,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: COLORS.green,
  },
  retryButtonPressed: { opacity: 0.8 },
  retryText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  offlineScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: COLORS.navy,
  },
  offlineBrandMark: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
    borderRadius: 20,
    backgroundColor: COLORS.green,
  },
  offlineBrandMarkText: {
    color: '#F7E09A',
    fontSize: 30,
    fontWeight: '900',
  },
  offlineContent: {
    width: '100%',
    marginTop: 24,
    alignItems: 'center',
  },
  offlineTitle: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '900',
  },
  offlineMessage: {
    marginTop: 10,
    color: '#C2CBD9',
    fontSize: 14,
    textAlign: 'center',
  },
  offlineRetryButton: {
    minHeight: 52,
    marginTop: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    paddingHorizontal: 30,
    backgroundColor: '#F7E09A',
  },
  offlineRetryText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '900',
  },
  disabled: { opacity: 0.8 },
});
