exports.handler = async function (event) {
  try {
    const query = event.queryStringParameters || {};
    const action = query.action || '';
    const bus = query.bus || '';

    const baseUrl =
      'https://script.google.com/macros/s/AKfycbzHBfbKjC3e_wJ-CiA7xU_zvtZxsW_Q_34oBetekKYlUSoL8uKOcA_S82HUcK6aBw/exec';

    const url = new URL(baseUrl);

    if (action) {
      url.searchParams.set('action', action);
    }

    if (bus) {
      url.searchParams.set('bus', bus);
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });

    const text = await response.text();

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
      body: text,
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: false,
        message: error.message || 'Proxy function error',
      }),
    };
  }
};