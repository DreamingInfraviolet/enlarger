#pragma once

#include "enlarger/ApiRouter.h"

#include <string>

namespace enlarger {

enum class HttpParseStatus { Incomplete, Complete, Invalid };

HttpParseStatus parseHttpRequest(const std::string& raw,
                                 std::size_t maxRequestBytes,
                                 HttpRequest& request);
std::string formatHttpResponseHeaders(const HttpResponse& response);

}  // namespace enlarger
