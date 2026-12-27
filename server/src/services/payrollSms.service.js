const ApiError = require('../utils/ApiError');

const getSmsConfiguration = () => {
    const apiKey = process.env.SMS_API_KEY;
    const senderId = process.env.SMS_SENDER_ID;
    if (!apiKey || !senderId) {
        throw new ApiError(503, 'SMS gateway configuration is missing on the server.');
    }
    return { apiKey, senderId };
};

const postGatewayRequest = async (endpoint, payload, operation) => {
    if (!endpoint) {
        throw new ApiError(503, `SMS gateway ${operation} endpoint is not configured on the server.`);
    }
    let response;
    try {
        response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(20000)
        });
    } catch (error) {
        throw new ApiError(502, `Could not connect to the SMS gateway for ${operation}.`);
    }

    const responseText = await response.text();
    if (!response.ok || !/(^|\D)202(\D|$)/.test(responseText)) {
        throw new ApiError(502, `The SMS gateway did not accept the ${operation} request.`);
    }
    return true;
};

const parseGatewayResponse = (responseText) => {
    const trimmed = String(responseText || '').trim();
    try {
        const parsed = JSON.parse(trimmed);
        return {
            responseCode: parsed.response_code ?? parsed.responseCode ?? parsed.code,
            successMessage: parsed.success_message || parsed.successMessage || '',
            errorMessage: parsed.error_message || parsed.errorMessage || ''
        };
    } catch {
        return { responseCode: trimmed, successMessage: '', errorMessage: '' };
    }
};

const gatewayErrorMessage = (responseText) => {
    const parsed = parseGatewayResponse(responseText);
    if (parsed.errorMessage) return parsed.errorMessage;
    if (String(parsed.responseCode) === '1032') {
        return 'SMS gateway IP whitelist denied. Server IP is not whitelisted in BulkSMSBD.';
    }
    if (parsed.successMessage) return parsed.successMessage;
    return String(responseText || 'Unknown SMS gateway response');
};

const normalizeBangladeshPhone = (value) => {
    let phone = String(value || '').replace(/\D/g, '');
    if (phone.length === 11 && phone.startsWith('0')) phone = `88${phone}`;
    if (!/^8801[3-9]\d{8}$/.test(phone)) return null;
    return phone;
};

const sendSinglePayrollSms = async ({ phone, message }) => {
    const config = getSmsConfiguration();
    const endpoint = process.env.SMS_API_URL;
    if (!endpoint) {
        throw new ApiError(503, 'SMS gateway single-SMS endpoint is not configured on the server.');
    }
    let response;
    try {
        response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                api_key: config.apiKey,
                senderid: config.senderId,
                number: phone,
                message
            }),
            signal: AbortSignal.timeout(20000)
        });
    } catch (error) {
        throw new ApiError(502, 'Could not connect to the SMS gateway for single SMS.');
    }
    const responseText = await response.text();
    const parsed = parseGatewayResponse(responseText);
    if (!response.ok || String(parsed.responseCode) !== '202') {
        throw new ApiError(502, gatewayErrorMessage(responseText), [{ gatewayResponse: parsed }]);
    }
    return true;
};

const sendBulkPayrollSms = async (messages) => {
    if (!Array.isArray(messages) || messages.length === 0) return true;
    const config = getSmsConfiguration();
    const endpoint = process.env.SMS_BULK_API_URL;
    if (!endpoint) {
        throw new ApiError(503, 'SMS gateway bulk-SMS endpoint is not configured on the server.');
    }
    let response;
    try {
        response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                api_key: config.apiKey,
                senderid: config.senderId,
                messages: messages.map(({ phone, message }) => ({
                    to: phone,
                    message
                }))
            }),
            signal: AbortSignal.timeout(20000)
        });
    } catch (error) {
        throw new ApiError(502, 'Could not connect to the SMS gateway for bulk SMS.');
    }
    const responseText = await response.text();
    const parsed = parseGatewayResponse(responseText);
    if (!response.ok || String(parsed.responseCode) !== '202') {
        throw new ApiError(502, gatewayErrorMessage(responseText), [{ gatewayResponse: parsed }]);
    }
    return true;
};

const getSmsGatewayBalance = async () => {
    const config = getSmsConfiguration();
    const endpoint = process.env.SMS_BALANCE_URL;
    if (!endpoint) {
        throw new ApiError(503, 'SMS gateway balance endpoint is not configured on the server.');
    }
    const url = new URL(endpoint);
    url.searchParams.set('api_key', config.apiKey);
    let response;
    try {
        response = await fetch(url, {
            method: 'GET',
            signal: AbortSignal.timeout(15000)
        });
    } catch (error) {
        throw new ApiError(502, 'Could not connect to the SMS gateway balance service.');
    }

    const responseText = await response.text();
    if (!response.ok) {
        throw new ApiError(502, 'The SMS gateway balance request failed.');
    }

    let balanceValue = responseText.trim();
    try {
        const parsed = JSON.parse(responseText);
        balanceValue = parsed.balance ?? parsed.data?.balance ?? parsed;
    } catch (error) {
        balanceValue = responseText.trim();
    }
    const balance = Number(balanceValue);
    if (!Number.isFinite(balance)) {
        throw new ApiError(502, 'The SMS gateway returned an unreadable balance.');
    }
    return balance;
};

module.exports = {
    normalizeBangladeshPhone,
    sendSinglePayrollSms,
    sendBulkPayrollSms,
    getSmsGatewayBalance
};
