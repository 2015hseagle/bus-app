exports.handler = async function (event) {
  try {
    const baseUrl =
      'https://script.google.com/macros/s/AKfycbzHBfbKjC3e_wJ-CiA7xU_zvtZxsW_Q_34oBetekKYlUSoL8uKOcA_S82HUcK6aBw/exec';

    const method = String(event.httpMethod || 'GET').toUpperCase();
    const query = event.queryStringParameters || {};
    const headers = {
      Accept: 'application/json',
    };

    if (method === 'GET') {
      const url = new URL(baseUrl);

      Object.keys(query).forEach((key) => {
        const value = query[key];
        if (value !== undefined && value !== null && String(value) !== '') {
          url.searchParams.set(key, String(value));
        }
      });

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers,
      });

      const text = await response.text();

      return {
        statusCode: response.status || 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
        body: text,
      };
    }

    if (method === 'POST') {
      let bodyData = {};

      try {
        bodyData = event.body ? JSON.parse(event.body) : {};
      } catch (parseError) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          },
          body: JSON.stringify({
            success: false,
            message: 'Invalid JSON body',
          }),
        };
      }

      const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyData),
      });

      const text = await response.text();

      return {
        statusCode: response.status || 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
        body: text,
      };
    }

    if (method === 'OPTIONS') {
      return {
        statusCode: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
        body: '',
      };
    }

    return {
      statusCode: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: JSON.stringify({
        success: false,
        message: 'Method not allowed',
      }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: JSON.stringify({
        success: false,
        message: error.message || 'Proxy function error',
      }),
    };
  }
};