#pragma once

#include <cstddef>

namespace enlarger::web {

#ifdef ARDUINO
extern const unsigned char kIndexHtml[];
#else
extern const char kIndexHtml[];
#endif
extern const std::size_t kIndexHtmlSize;
extern const bool kIndexHtmlGzip;

}  // namespace enlarger::web
