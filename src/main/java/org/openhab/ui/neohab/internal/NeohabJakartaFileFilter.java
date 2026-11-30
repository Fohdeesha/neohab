/*
 * Copyright (c) 2026 neohab contributors
 *
 * See the NOTICE file(s) distributed with this work for additional
 * information.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.openhab.ui.neohab.internal;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.URLConnection;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.osgi.service.component.annotations.Component;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * On openHAB 5.3 and newer, where the whiteboard only takes jakarta filters: sets the cache headers as
 * {@link NeohabCacheFilter} does up to 5.2, and serves the app's files itself. Jetty 12.1's resource cache
 * fails or drops a file when two clients ask for it while the cache is evicting, which is two wall panels
 * reloading after a restart. Whatever this does not answer goes on to the whiteboard resource as before.
 *
 * @author Jon Sands - Initial contribution
 */
@Component(service = Filter.class, property = "osgi.http.whiteboard.filter.pattern=" + NeohabTile.RESOURCE_PATH + "/*")
@NonNullByDefault
public class NeohabJakartaFileFilter implements Filter {

    // the entries' own times can be identical in two builds, so a new jar or a restart is what changes it
    private final long started = System.currentTimeMillis() / 1000 * 1000;

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (request instanceof HttpServletRequest && response instanceof HttpServletResponse) {
            HttpServletRequest req = (HttpServletRequest) request;
            HttpServletResponse res = (HttpServletResponse) response;
            String cacheControl = CacheControl.forUri(req.getRequestURI());
            if (cacheControl != null) {
                res.setHeader("Cache-Control", cacheControl);
            }
            if (serve(req, res)) {
                return;
            }
        }
        chain.doFilter(request, response);
    }

    private boolean serve(HttpServletRequest req, HttpServletResponse res) throws IOException {
        boolean head = "HEAD".equals(req.getMethod());
        if ((!head && !"GET".equals(req.getMethod())) || req.getHeader("Range") != null) {
            return false;
        }
        String pathInfo = req.getPathInfo();
        String entry = WebFiles.entryFor(req.getServletPath() + (pathInfo == null ? "" : pathInfo));
        if (entry == null) {
            return false;
        }
        String type = req.getServletContext().getMimeType(entry);
        URL url = NeohabJakartaFileFilter.class.getClassLoader().getResource(entry);
        // no type is a folder or something the whiteboard should decide about
        if (type == null || url == null) {
            return false;
        }
        res.setDateHeader("Last-Modified", started);
        if (WebFiles.notModified(req.getHeader("If-None-Match"), ifModifiedSince(req), started)) {
            res.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
            return true;
        }
        URLConnection connection = url.openConnection();
        res.setContentType(type);
        long length = connection.getContentLengthLong();
        if (length >= 0) {
            res.setContentLengthLong(length);
        }
        if (!head) {
            try (InputStream in = connection.getInputStream()) {
                in.transferTo(res.getOutputStream());
            }
        }
        return true;
    }

    private static long ifModifiedSince(HttpServletRequest req) {
        try {
            return req.getDateHeader("If-Modified-Since");
        } catch (IllegalArgumentException e) {
            return -1;
        }
    }
}
