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

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;

/**
 * How long a browser may keep each part of the web app, shared by the javax and jakarta filters.
 *
 * @author Jon Sands - Initial contribution
 */
@NonNullByDefault
final class CacheControl {

    private static final String REVALIDATE = "no-cache";

    private static final String IMMUTABLE = "public, max-age=31536000, immutable";

    private CacheControl() {
    }

    static @Nullable String forUri(String uri) {
        // a path can carry a query string, so compare on the last segment
        String path = uri;
        int query = path.indexOf('?');
        if (query >= 0) {
            path = path.substring(0, query);
        }
        if (path.endsWith("/") || path.endsWith("/index.html") || path.endsWith("/manifest.json")
                || path.endsWith("/sw.js") || path.endsWith("/registerSW.js")) {
            return REVALIDATE;
        }
        if (path.contains(NeohabTile.RESOURCE_PATH + "/assets/")) {
            return IMMUTABLE;
        }
        return null;
    }
}
