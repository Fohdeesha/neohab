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

import javax.servlet.Filter;
import javax.servlet.FilterChain;
import javax.servlet.FilterConfig;
import javax.servlet.ServletException;
import javax.servlet.ServletRequest;
import javax.servlet.ServletResponse;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.osgi.service.component.annotations.Component;

/**
 * Tells browsers how long they may keep each part of the web app. Without it the whiteboard
 * sends no Cache-Control at all, so a returning user kept the old index.html after an upgrade.
 * This one is for openHAB up to 5.2, {@link NeohabJakartaFileFilter} for 5.3 and newer.
 *
 * @author Jon Sands - Initial contribution
 */
@Component(service = Filter.class, property = "osgi.http.whiteboard.filter.pattern=" + NeohabTile.RESOURCE_PATH + "/*")
@NonNullByDefault
public class NeohabCacheFilter implements Filter {

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (request instanceof HttpServletRequest && response instanceof HttpServletResponse) {
            String cacheControl = CacheControl.forUri(((HttpServletRequest) request).getRequestURI());
            if (cacheControl != null) {
                ((HttpServletResponse) response).setHeader("Cache-Control", cacheControl);
            }
        }
        chain.doFilter(request, response);
    }

    @Override
    public void init(FilterConfig config) throws ServletException {
    }

    @Override
    public void destroy() {
    }
}
